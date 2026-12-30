// lib/guardian/disruptionContent.ts
//
// ONE place that decides how a Guardian change is classified, described and
// what the user should do. The notifier (emails/SMS/push) and the trip page
// ("What changed" / "What should I do?") both use it, so the rules cannot drift.
//
// Pure: no database, no provider. Deterministic rule-based guidance, no AI, no
// legal advice. Unknown stays unknown: nothing is invented (causes, policies,
// alternative flights, gate or terminal values).

import { airlineActions, type AirlineActions } from '@/lib/guardian/airlineActions';
import { alertCopy } from '@/lib/guardian/alertCopy';
import type { AppLocale } from '@/lib/i18n/appLocale';

export type ChangeSeverity = 'INFO' | 'IMPORTANT' | 'CRITICAL';

// ── Product thresholds (not legal eligibility thresholds) ───────────────────

/** Arrival-delay buckets the worker fires events on (a new event only when a higher bucket is reached). */
export const DELAY_BUCKETS = [15, 30, 60, 120, 180, 240] as const;

export const getDelayBucket = (minutes: number): number => {
    let bucket = 0;
    for (const threshold of DELAY_BUCKETS) if (minutes >= threshold) bucket = threshold;
    return bucket;
};

export const DELAY_NOTIFY_MIN = 30;       // below: dashboard/history only
export const DELAY_CRITICAL_MIN = 120;
export const GATE_NOTIFY_WITHIN_HOURS = 6; // gate/terminal changes further out are history only
export const SCHEDULE_NOTIFY_MIN = 30;
export const SCHEDULE_CRITICAL_MIN = 180;

/** Tiers of TOTAL schedule shift (vs the original schedule) a user is told about. */
export const SCHEDULE_TIERS = [30, 60, 120, 180] as const;
export const scheduleTier = (minutes: number): number => {
    const m = Math.abs(minutes);
    let tier = 0;
    for (const t of SCHEDULE_TIERS) if (m >= t) tier = t;
    return tier;
};

export const SCHEDULE_STEP_MIN = 15;

/**
 * Is this schedule worth a new message? Both values are signed shifts from the ORIGINAL schedule.
 * Yes when it is 30+ minutes away from what the user was last told (including a move back),
 * when an already material change moved another 15+, or when it newly reaches 3 hours.
 */
export function isScheduleNews(totalShift: number, toldShift: number): boolean {
    const since = Math.abs(totalShift - toldShift);
    if (since >= SCHEDULE_NOTIFY_MIN) return true;
    if (Math.abs(totalShift) >= SCHEDULE_CRITICAL_MIN && Math.abs(toldShift) < SCHEDULE_CRITICAL_MIN) return true;
    return Math.abs(totalShift) >= SCHEDULE_NOTIFY_MIN && since >= SCHEDULE_STEP_MIN;
}

export type ChangeFacts =
    | { kind: 'DELAY'; minutes: number; previousMinutes: number; final?: boolean }
    | { kind: 'CANCELLATION'; scheduled?: string | null }
    | { kind: 'GATE_CHANGE'; from: string | null; to: string | null; which: 'departure' | 'arrival'; hoursToDeparture: number | null }
    | { kind: 'TERMINAL_CHANGE'; from: string | null; to: string | null; which?: 'departure' | 'arrival'; hoursToDeparture: number | null }
    | {
        kind: 'SCHEDULE_CHANGE';
        part?: 'departure' | 'arrival';
        shiftMinutes: number;                 // previous verified -> current verified (signed)
        originalShiftMinutes?: number | null; // original -> current (signed); the total the user cares about
        previousShiftMinutes?: number | null; // original -> previous (signed)
        toldShiftMinutes?: number | null;     // original -> what the user was last told (signed; 0 = never told)
        original?: string | null;             // local wall-clock labels
        from?: string | null;                 // previous
        to?: string | null;                   // current
        airportOrDateChanged?: boolean;
        airportChange?: { which: 'origin' | 'destination'; from: string; to: string };
    };

export interface FlightIdentity {
    flightNumber: string | null;      // "QF549"
    airlineCode: string | null;       // "QF"
    airlineName?: string | null;      // "Qantas"
    origin: string | null;
    destination: string | null;
}

export const flightLabel = (flight: FlightIdentity): string => flight.flightNumber || 'your flight';
export const routeLabel = (flight: FlightIdentity): string | null =>
    flight.origin && flight.destination ? `${flight.origin} → ${flight.destination}` : null;

// ── Severity ────────────────────────────────────────────────────────────────

export function classifyChange(facts: ChangeFacts): ChangeSeverity {
    switch (facts.kind) {
        case 'CANCELLATION':
            return 'CRITICAL';
        case 'DELAY':
            if (facts.minutes >= DELAY_CRITICAL_MIN) return 'CRITICAL';
            return facts.minutes >= DELAY_NOTIFY_MIN ? 'IMPORTANT' : 'INFO';
        case 'GATE_CHANGE':
        case 'TERMINAL_CHANGE':
            // Unknown timing is not assumed to be urgent.
            return facts.hoursToDeparture !== null && facts.hoursToDeparture >= 0 && facts.hoursToDeparture <= GATE_NOTIFY_WITHIN_HOURS
                ? 'IMPORTANT' : 'INFO';
        case 'SCHEDULE_CHANGE': {
            // Judged by the total shift from the ORIGINAL schedule, or by the distance from
            // what the user was last told when that is larger (a flight moving back earlier).
            const total = facts.originalShiftMinutes ?? facts.shiftMinutes;
            const sinceTold = facts.toldShiftMinutes == null ? 0 : total - facts.toldShiftMinutes;
            const shift = Math.max(Math.abs(total), Math.abs(sinceTold));
            if (facts.airportOrDateChanged || shift >= SCHEDULE_CRITICAL_MIN) return 'CRITICAL';
            return shift >= SCHEDULE_NOTIFY_MIN ? 'IMPORTANT' : 'INFO';
        }
    }
}

/**
 * Should this change reach the user? Severity must be IMPORTANT+, and a delay must be a
 * MATERIAL step beyond what the user was already told (a higher bucket than before),
 * so an unchanged or barely changed delay never produces a second email.
 */
export function isNotifiable(facts: ChangeFacts): boolean {
    if (classifyChange(facts) === 'INFO') return false;
    if (facts.kind === 'DELAY') return getDelayBucket(facts.minutes) > getDelayBucket(facts.previousMinutes);
    if (facts.kind === 'SCHEDULE_CHANGE' && !facts.airportOrDateChanged) {
        // 18:50 -> 18:52 is not news; 18:45 -> 19:10 is.
        return isScheduleNews(facts.originalShiftMinutes ?? facts.shiftMinutes, facts.toldShiftMinutes ?? 0);
    }
    return true;
}

// ── What changed ────────────────────────────────────────────────────────────

export interface ChangeDescription {
    headline: string;     // "Arrival delay detected"
    whatChanged: string;  // one plain sentence
    before: string | null;
    now: string | null;
    delta: string | null;
    original?: string | null;
}

export function describeChange(facts: ChangeFacts, flight: FlightIdentity, locale: AppLocale = 'en'): ChangeDescription {
    const c = alertCopy(locale);
    const f = flight.flightNumber || c.yourFlight;
    switch (facts.kind) {
        case 'DELAY': {
            const d = c.min(facts.minutes);
            return {
                headline: c.delayHeadline(Boolean(facts.final)),
                whatChanged: c.delayChanged(f, d, Boolean(facts.final)),
                before: facts.previousMinutes > 0 ? c.late(c.min(facts.previousMinutes)) : c.onSchedule,
                now: c.late(d),
                delta: `+${d}`,
            };
        }
        case 'CANCELLATION':
            return { headline: c.cancelHeadline, whatChanged: c.cancelChanged(f), before: null, now: c.cancelled, delta: null };
        case 'GATE_CHANGE': {
            const side = c.side(facts.which);
            return {
                headline: c.gateHeadline(side),
                whatChanged: facts.from && facts.to ? c.gateFromTo(side, facts.from, facts.to) : facts.to ? c.gateNow(side, facts.to) : c.gateUnknown(side),
                before: facts.from,
                now: facts.to,
                delta: null,
            };
        }
        case 'TERMINAL_CHANGE': {
            const side = c.side(facts.which ?? 'departure');
            return {
                headline: c.terminalHeadline,
                whatChanged: facts.from && facts.to ? c.terminalFromTo(side, facts.from, facts.to) : facts.to ? c.terminalNow(side, facts.to) : c.terminalUnknown(side),
                before: facts.from,
                now: facts.to,
                delta: null,
            };
        }
        case 'SCHEDULE_CHANGE': {
            const part = facts.part === 'arrival' ? 'arrival' : 'departure';
            if (facts.airportChange) {
                const ac = facts.airportChange;
                return {
                    headline: c.airportHeadline,
                    whatChanged: c.airportChanged(c.side(ac.which === 'origin' ? 'departure' : 'arrival'), ac.from, ac.to),
                    before: ac.from,
                    now: ac.to,
                    delta: null,
                };
            }
            const total = facts.originalShiftMinutes ?? facts.shiftMinutes;
            const d = c.min(Math.abs(total));
            return {
                headline: c.scheduleHeadline,
                whatChanged: facts.from && facts.to ? c.scheduleFromTo(part, facts.from, facts.to) : c.scheduleMoved(part, d, total < 0),
                before: facts.from ?? null,
                now: facts.to ?? null,
                delta: `${total < 0 ? '-' : '+'}${d}${facts.originalShiftMinutes != null ? ` ${c.fromOriginal}` : ''}`,
                original: facts.original && facts.original !== facts.from ? facts.original : null,
            };
        }
    }
}

// ── What should I do? ───────────────────────────────────────────────────────

export interface ActionGuidance {
    required: boolean;      // does the user need to do something now?
    summary: string;        // short state for the dashboard card
    steps: string[];        // plain, deterministic guidance
}

export function actionGuidance(facts: ChangeFacts | null, airlineName?: string | null, locale: AppLocale = 'en'): ActionGuidance {
    const c = alertCopy(locale);
    const named = airlineName?.trim() || null;
    if (!facts) return { required: false, summary: c.noAction, steps: [c.noActionSteps] };
    switch (facts.kind) {
        case 'CANCELLATION':
            return { required: true, summary: c.rebook, steps: [c.rebookStep(named), c.keepBooking, c.keepReasonableReceipts] };
        case 'DELAY':
            if (facts.minutes >= 60) return { required: true, summary: c.checkUpdate, steps: [c.delayLongStep(named), c.keepReceipts] };
            if (facts.minutes >= DELAY_NOTIFY_MIN) return { required: true, summary: c.checkUpdate, steps: [c.delayShortStep(named)] };
            return { required: false, summary: c.noAction, steps: [c.delayMinorStep] };
        case 'GATE_CHANGE':
            return { required: true, summary: c.gateSummary, steps: [facts.to ? c.gateStepKnown : c.gateStepUnknown] };
        case 'TERMINAL_CHANGE':
            return { required: true, summary: c.terminalSummary, steps: [c.terminalStep(named)] };
        case 'SCHEDULE_CHANGE':
            if (facts.airportChange) return { required: true, summary: c.airportSummary, steps: [c.airportStep(named)] };
            return {
                required: classifyChange(facts) !== 'INFO',
                summary: classifyChange(facts) !== 'INFO' ? c.checkUpdate : c.noAction,
                steps: [c.scheduleStep(named)],
            };
    }
}

// ── Compensation wording (existing hedged language; never standalone) ──────

export interface CompensationLike {
    regime?: string | null;
    status?: string | null;
    amount?: number | null;
    currency?: string | null;
}

/** Only for a meaningful disruption AND a LIKELY_ELIGIBLE engine result. NOT_ELIGIBLE / NEEDS_INFO / NONE add nothing. */
export function compensationNote(facts: ChangeFacts, assessment: CompensationLike | null | undefined, locale: AppLocale = 'en'): string | null {
    if (!assessment || assessment.status !== 'LIKELY_ELIGIBLE') return null;
    if (classifyChange(facts) === 'INFO') return null;
    if (facts.kind !== 'DELAY' && facts.kind !== 'CANCELLATION') return null;
    const scheme = !assessment.regime || assessment.regime === 'NONE' ? 'EU261/UK261' : assessment.regime;
    const amount = assessment.amount != null && assessment.currency ? `${assessment.currency} ${assessment.amount}` : null;
    return alertCopy(locale).compensation(scheme, amount);
}

// ── Subject line (human, never an internal severity label) ─────────────────

export function emailSubject(facts: ChangeFacts, flight: FlightIdentity, locale: AppLocale = 'en'): string {
    const c = alertCopy(locale);
    const f = flight.flightNumber || c.yourFlight;
    switch (facts.kind) {
        case 'CANCELLATION': return c.subjectCancelled(f);
        case 'DELAY': return c.subjectDelay(f, c.min(facts.minutes), Boolean(facts.final));
        case 'GATE_CHANGE': return c.subjectGate(f, facts.to);
        case 'TERMINAL_CHANGE': return c.subjectTerminal(f, facts.to);
        case 'SCHEDULE_CHANGE': return facts.airportChange ? c.subjectAirport(f) : c.subjectSchedule(f);
    }
}

export type { AirlineActions };
export { airlineActions };
