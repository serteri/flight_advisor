// lib/ops/status.ts
//
// Pure rules for the ops module (airport-transfer flight tracking): how a
// provider result becomes a board status, and how a status is shown. No I/O.

import type { NormalizedFlight } from '@/lib/flightData/aerodatabox';
import { bestArrivalEstimateUtc } from '@/lib/flightData/aerodatabox';

export type OpsStatus = 'ON_TIME' | 'DELAYED' | 'EARLY' | 'CANCELLED' | 'DIVERTED' | 'LANDED' | 'UNKNOWN';

/** 15 minutes or more either way is worth a driver's attention. */
export const NOTABLE_MINUTES = 15;

export interface OpsSnapshot {
    origin: string | null;
    destination: string | null;
    scheduledArrival: Date | null;
    estimatedArrival: Date | null;
    status: OpsStatus;
    terminal: string | null;
    gate: string | null;
    /** Signed: positive = late, negative = early, against the scheduled arrival. */
    delayMinutes: number | null;
}

export const EMPTY_SNAPSHOT: OpsSnapshot = {
    origin: null, destination: null, scheduledArrival: null, estimatedArrival: null,
    status: 'UNKNOWN', terminal: null, gate: null, delayMinutes: null,
};

const toDate = (iso: string | null): Date | null => {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
};

export function signedDelayMinutes(scheduled: Date | null, estimated: Date | null): number | null {
    if (!scheduled || !estimated) return null;
    return Math.round((estimated.getTime() - scheduled.getTime()) / 60000);
}

export function deriveStatus(provider: NormalizedFlight['status'], delayMinutes: number | null): OpsStatus {
    if (provider === 'cancelled') return 'CANCELLED';
    if (provider === 'diverted') return 'DIVERTED';
    if (provider === 'landed') return 'LANDED';
    if (provider === 'unknown' && delayMinutes === null) return 'UNKNOWN';
    if (delayMinutes !== null && delayMinutes >= NOTABLE_MINUTES) return 'DELAYED';
    if (delayMinutes !== null && delayMinutes <= -NOTABLE_MINUTES) return 'EARLY';
    return 'ON_TIME';
}

/** Provider flight → what the board stores. Arrival-side fields only. */
export function snapshotFromFlight(flight: NormalizedFlight): OpsSnapshot {
    const scheduledArrival = toDate(flight.scheduledArrivalUtc);
    const estimatedArrival = toDate(bestArrivalEstimateUtc(flight));
    const delayMinutes = signedDelayMinutes(scheduledArrival, estimatedArrival);
    return {
        origin: flight.origin.iata,
        destination: flight.destination.iata,
        scheduledArrival,
        estimatedArrival,
        status: deriveStatus(flight.status, delayMinutes),
        terminal: flight.arrivalTerminal,
        gate: flight.arrivalGate,
        delayMinutes,
    };
}

export type BadgeTone = 'green' | 'amber' | 'red' | 'blue' | 'gray';

export const STATUS_LABEL: Record<OpsStatus, string> = {
    ON_TIME: 'On time',
    DELAYED: 'Delayed',
    EARLY: 'Early',
    CANCELLED: 'Cancelled',
    DIVERTED: 'Diverted',
    LANDED: 'Landed',
    UNKNOWN: 'Not verified',
};

export function statusTone(status: OpsStatus): BadgeTone {
    switch (status) {
        case 'ON_TIME': return 'green';
        case 'DELAYED':
        case 'EARLY': return 'amber';
        case 'CANCELLED':
        case 'DIVERTED': return 'red';
        case 'LANDED': return 'blue';
        default: return 'gray';
    }
}

/** "+25 min late", "10 min early", "On schedule", or null when unknown. */
export function describeDelta(delayMinutes: number | null): string | null {
    if (delayMinutes === null) return null;
    if (delayMinutes >= NOTABLE_MINUTES) return `${formatDuration(delayMinutes)} late`;
    if (delayMinutes <= -NOTABLE_MINUTES) return `${formatDuration(-delayMinutes)} early`;
    return 'On schedule';
}

export function formatDuration(minutes: number): string {
    const m = Math.abs(Math.round(minutes));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return rest ? `${h} h ${rest} min` : `${h} h`;
}

// ── Board window ────────────────────────────────────────────────────────────

/** YYYY-MM-DD of an instant on the wall clock of an IANA time zone; null for an unknown zone. */
export function localDateIn(instant: Date, timeZone: string): string | null {
    try {
        const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
        const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
        return `${get('year')}-${get('month')}-${get('day')}`;
    } catch {
        return null;
    }
}

export function addDays(date: string, days: number): string {
    const d = new Date(`${date}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

export interface BoardFlight {
    flightDate: string;
    scheduledArrival: Date | null;
    estimatedArrival: Date | null;
}

/** The instant the board sorts by: best arrival estimate, else schedule, else noon UTC of the flight date. */
export function effectiveArrival(f: BoardFlight): Date {
    return f.estimatedArrival ?? f.scheduledArrival ?? new Date(`${f.flightDate}T12:00:00.000Z`);
}

/** Flights arriving today or tomorrow on the operator's wall clock, earliest first. */
export function selectBoard<T extends BoardFlight>(flights: T[], now: Date, timeZone: string): T[] {
    const today = localDateIn(now, timeZone);
    if (!today) return [];
    const wanted = new Set([today, addDays(today, 1)]);
    return flights
        .filter((f) => {
            const when = f.estimatedArrival ?? f.scheduledArrival;
            const day = when ? localDateIn(when, timeZone) : f.flightDate;
            return day !== null && wanted.has(day);
        })
        .sort((a, b) => effectiveArrival(a).getTime() - effectiveArrival(b).getTime());
}
