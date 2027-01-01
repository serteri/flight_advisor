// lib/connections/engine.ts
//
// Deterministic layover assessment: no network calls, no delay statistics. The
// required time is the sum of the listed steps; risk is the margin left over.

import { translator, type Translate } from '@/lib/i18n/toolText/translate';
import { getAirportProfile, type AirportProfile, type TransferType } from '@/lib/connections/airports';

export type { TransferType } from '@/lib/connections/airports';
export type TicketType = 'SINGLE_TICKET' | 'SELF_TRANSFER';
export type TerminalChange = 'SAME' | 'DIFFERENT' | 'UNKNOWN';
export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export interface ConnectionInput {
    airportCode: string;
    layoverMinutes: number;
    transferType: TransferType;
    ticketType: TicketType;
    terminalChange: TerminalChange;
    hasCheckedBag: boolean;
}

export type StepKey = 'DEPLANE' | 'TRANSIT' | 'TERMINAL_CHANGE' | 'CONTROLS' | 'BAG_RECLAIM' | 'BAG_DROP' | 'CHECK_IN' | 'GATE';

export interface Step { key: StepKey; label: string; minutes: number }

export interface ConnectionResult {
    airport: AirportProfile;
    riskLevel: RiskLevel;
    requiredMinutes: number;
    layoverMinutes: number;
    bufferMinutes: number;
    steps: Step[];
    checklist: string[];
    warnings: string[];
}

export const MAX_LAYOVER_MINUTES = 48 * 60;

const DEPLANE_MIN = 10;
const BAG_RECLAIM_MIN = 25;
const BAG_DROP_MIN = 10;
const SELF_CHECK_IN_MIN = 20;
/** Typical bag-drop deadline before departure on a separate ticket. */
const BAG_CUTOFF_MIN = { DOMESTIC: 45, INTERNATIONAL: 60 } as const;
const GATE_MIN = { DOMESTIC: 15, INTERNATIONAL: 20 } as const;
/** Share of the remaining baseline spent in passport and security queues. */
const CONTROLS_SHARE: Record<TransferType, number> = { DOM_TO_DOM: 0.2, DOM_TO_INT: 0.5, INT_TO_DOM: 0.65, INT_TO_INT: 0.5 };

// Margin (minutes) needed for each level; anything below `high` is CRITICAL.
export const RISK_THRESHOLDS: Record<TicketType, { low: number; moderate: number; high: number }> = {
    SINGLE_TICKET: { low: 30, moderate: 0, high: -15 },
    // No protection if it goes wrong, so more margin is needed.
    SELF_TRANSFER: { low: 60, moderate: 30, high: 0 },
};

export function riskFor(bufferMinutes: number, ticket: TicketType): RiskLevel {
    const t = RISK_THRESHOLDS[ticket];
    if (bufferMinutes >= t.low) return 'LOW';
    if (bufferMinutes >= t.moderate) return 'MODERATE';
    return bufferMinutes >= t.high ? 'HIGH' : 'CRITICAL';
}

export function isValidAirportCode(code: string): boolean {
    return /^[A-Za-z]{3}$/.test(code.trim());
}

function buildSteps(input: ConnectionInput, airport: AirportProfile): Step[] {
    const departure = input.transferType.endsWith('INT') ? 'INTERNATIONAL' : 'DOMESTIC';
    const self = input.ticketType === 'SELF_TRANSFER';
    const mandatoryReclaim = input.transferType.startsWith('INT')
        && airport.bagReclaim[input.transferType as 'INT_TO_DOM' | 'INT_TO_INT'];
    const reclaim = input.hasCheckedBag && (self || mandatoryReclaim);

    // The baseline split: deplaning, controls, walking, gate close.
    const rest = airport.mct[input.transferType] - DEPLANE_MIN - GATE_MIN[departure];
    const controls = Math.round(rest * CONTROLS_SHARE[input.transferType]);
    const steps: Step[] = [
        { key: 'DEPLANE', label: 'Leaving the aircraft', minutes: DEPLANE_MIN },
        { key: 'TRANSIT', label: 'Walking or riding to your next gate', minutes: rest - controls },
        { key: 'CONTROLS', label: 'Passport and security checks', minutes: controls },
    ];

    if (input.terminalChange !== 'SAME' && airport.terminalChangeMinutes > 0) {
        const unknown = input.terminalChange === 'UNKNOWN';
        steps.push({
            key: 'TERMINAL_CHANGE',
            label: unknown ? 'Possible terminal change (half allowance)' : 'Changing terminals',
            minutes: unknown ? Math.ceil(airport.terminalChangeMinutes / 2) : airport.terminalChangeMinutes,
        });
    }

    if (reclaim) {
        steps.push(
            { key: 'BAG_RECLAIM', label: 'Waiting for and collecting checked bags', minutes: BAG_RECLAIM_MIN },
            { key: 'BAG_DROP', label: 'Dropping bags again', minutes: BAG_DROP_MIN },
        );
    }

    if (self && reclaim) {
        // The bag-drop deadline already contains the gate-close time.
        steps.push({ key: 'GATE', label: 'Bag-drop deadline before departure', minutes: BAG_CUTOFF_MIN[departure] });
    } else {
        if (self) steps.push({ key: 'CHECK_IN', label: 'Check-in or boarding pass and re-entry', minutes: SELF_CHECK_IN_MIN });
        steps.push({ key: 'GATE', label: 'Gate closes before departure', minutes: GATE_MIN[departure] });
    }
    return steps;
}

function buildChecklist(input: ConnectionInput, airport: AirportProfile, risk: RiskLevel, steps: Step[]): string[] {
    const self = input.ticketType === 'SELF_TRANSFER';
    const list: string[] = [];

    if (self) {
        list.push('Separate tickets: if you miss the second flight, the airline normally owes you nothing and you may have to buy a new ticket.');
        list.push('Check the second airline’s check-in and bag-drop deadlines, and consider insurance that covers missed self-transfers.');
        list.push('Confirm you are allowed to enter the country if you must pass immigration to check in again (visa or travel authorisation).');
    } else {
        list.push('Single ticket: if the first flight is late, the airline is usually responsible for rebooking you. Confirm both flights are on one booking reference.');
    }

    if (steps.some((s) => s.key === 'BAG_RECLAIM')) {
        list.push('You will need to collect your checked bag and hand it in again during this connection.');
    } else if (input.hasCheckedBag) {
        list.push('Ask at check-in to confirm your bag is tagged to your final destination.');
    }
    if (input.terminalChange === 'UNKNOWN') list.push('Look up both terminals before you travel and run this check again.');
    if (input.terminalChange === 'DIFFERENT') list.push('Find out how to get between your terminals before you land.');

    if (risk === 'CRITICAL') list.push('Do not rely on this connection: ask for a later flight or choose another itinerary.');
    else if (risk === 'HIGH') list.push('Look for a later onward flight. If you keep this one, travel with cabin bags only and sit near the front.');
    else if (risk === 'MODERATE') list.push('Go straight to your next gate and tell the cabin crew about your connection.');
    else list.push('You have a reasonable margin. Still check your departure gate when you land.');

    list.push(airport.borderNote);
    return list;
}

export function assessConnection(input: ConnectionInput, tx: Translate = translator()): ConnectionResult {
    if (!isValidAirportCode(input.airportCode)) throw new RangeError('airportCode must be a 3-letter IATA code');
    if (!Number.isInteger(input.layoverMinutes) || input.layoverMinutes <= 0 || input.layoverMinutes > MAX_LAYOVER_MINUTES) {
        throw new RangeError(`layoverMinutes must be a whole number from 1 to ${MAX_LAYOVER_MINUTES}`);
    }

    const airport = getAirportProfile(input.airportCode);
    const steps = buildSteps(input, airport);
    const requiredMinutes = steps.reduce((sum, s) => sum + s.minutes, 0);
    const bufferMinutes = input.layoverMinutes - requiredMinutes;
    const riskLevel = riskFor(bufferMinutes, input.ticketType);

    const warnings: string[] = [];
    if (airport.generic) warnings.push(tx('Generic estimate: we have no curated data for this airport.'));
    if (!airport.hasDomestic && input.transferType !== 'INT_TO_INT') {
        warnings.push(tx('{iata} has no regular domestic flights. Check the connection type.', { iata: airport.iata }));
    }

    return {
        airport: { ...airport, name: airport.generic ? tx('{iata} (generic estimate)', { iata: airport.iata }) : tx(airport.name) },
        riskLevel, requiredMinutes, layoverMinutes: input.layoverMinutes, bufferMinutes,
        steps: steps.map((step) => ({ ...step, label: tx(step.label) })),
        checklist: buildChecklist(input, airport, riskLevel, steps).map((item) => tx(item)), warnings,
    };
}
