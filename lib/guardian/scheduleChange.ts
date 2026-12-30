// lib/guardian/scheduleChange.ts
//
// Detects a real schedule change between two VERIFIED provider observations.
//   previous  = the last schedule we stored from the provider (never a placeholder:
//               segment.scheduled*Utc is only ever written from provider data)
//   current   = the schedule the provider reports now
//   original  = the first verified schedule (kept forever, never overwritten)
//
// Pure. A change is only reported when BOTH sides of a comparison are known. The
// event payload carries structured evidence (ISO instants, signed shifts, local
// labels), never only prose, so a later evidence report can use it as is.

import { localWallClock } from '@/lib/flightData/legs';
import { isScheduleNews, scheduleTier } from '@/lib/guardian/disruptionContent';

export const SCHEDULE_RECORD_MIN = 15;      // smaller moves are noise unless they cross a tier
export const DATE_CHANGE_MIN = 12 * 60;     // a move this large is a different day / different flight

export interface ScheduleSide {
    departureUtc: Date | string | null;
    arrivalUtc: Date | string | null;
}

export interface ScheduleChangeInput {
    previous: ScheduleSide & { origin: string | null; destination: string | null };
    current: ScheduleSide & { origin: string | null; destination: string | null };
    original?: ScheduleSide | null;
    /** Shift from original the user was last told about, per leg. Absent = never told. */
    told?: { departure?: number | null; arrival?: number | null } | null;
    originTimeZone?: string | null;
    destinationTimeZone?: string | null;
}

export interface LegChange {
    part: 'departure' | 'arrival';
    originalUtc: string | null;
    previousUtc: string;
    currentUtc: string;
    originalLocal: string | null;
    previousLocal: string | null;
    currentLocal: string | null;
    shiftMinutes: number;                  // previous -> current
    originalShiftMinutes: number | null;   // original -> current
    previousShiftMinutes: number | null;   // original -> previous
    toldShiftMinutes: number;              // original -> last told (0 = never told)
}

export interface ScheduleChangeResult {
    primary: LegChange | null;
    departure: LegChange | null;
    arrival: LegChange | null;
    airportChange: { which: 'origin' | 'destination'; from: string; to: string } | null;
    dateChanged: boolean;
}

const ms = (value: Date | string | null | undefined): number | null => {
    if (!value) return null;
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? null : t;
};
const iso = (t: number) => new Date(t).toISOString();
const minutes = (a: number, b: number) => Math.round((b - a) / 60000);

/** "18:15", or "16 Oct 18:15" when the day differs from `referenceUtc`'s day at the same airport. */
export function localLabel(utcIso: string | null, timeZone: string | null | undefined, referenceUtc?: string | null): string | null {
    if (!utcIso) return null;
    const local = localWallClock({ utc: utcIso }, timeZone);
    if (!local) return `${utcIso.slice(11, 16)} UTC`;
    const hm = local.slice(11, 16);
    const refLocal = referenceUtc ? localWallClock({ utc: referenceUtc }, timeZone) : null;
    if (refLocal && refLocal.slice(0, 10) !== local.slice(0, 10)) {
        const [, m, d] = local.slice(0, 10).split('-');
        const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1];
        return `${Number(d)} ${month} ${hm}`;
    }
    return hm;
}

function legChange(
    part: 'departure' | 'arrival',
    previous: Date | string | null,
    current: Date | string | null,
    original: Date | string | null | undefined,
    timeZone: string | null | undefined,
    told: number,
): LegChange | null {
    const p = ms(previous);
    const c = ms(current);
    if (p === null || c === null) return null; // never compare against an unknown side
    const o = ms(original) ?? p;               // no stored original yet: the previous verified value is the baseline
    const shift = minutes(p, c);
    const originalShift = minutes(o, c);
    const previousShift = minutes(o, p);
    const tierChanged = scheduleTier(originalShift) !== scheduleTier(previousShift);
    // Small steps still count when they add up to something the user has not been told.
    const news = shift !== 0 && isScheduleNews(originalShift, told);
    if (Math.abs(shift) < SCHEDULE_RECORD_MIN && !tierChanged && !news) return null;
    return {
        part,
        originalUtc: iso(o),
        previousUtc: iso(p),
        currentUtc: iso(c),
        originalLocal: localLabel(iso(o), timeZone, iso(c)),
        previousLocal: localLabel(iso(p), timeZone, iso(c)),
        currentLocal: localLabel(iso(c), timeZone, iso(o)),
        shiftMinutes: shift,
        originalShiftMinutes: originalShift,
        previousShiftMinutes: previousShift,
        toldShiftMinutes: told,
    };
}

const known = (code: string | null | undefined) => Boolean(code && code.trim() && code.trim().toUpperCase() !== 'UNK');

export function detectScheduleChange(input: ScheduleChangeInput): ScheduleChangeResult | null {
    const departure = legChange('departure', input.previous.departureUtc, input.current.departureUtc, input.original?.departureUtc, input.originTimeZone, input.told?.departure ?? 0);
    const arrival = legChange('arrival', input.previous.arrivalUtc, input.current.arrivalUtc, input.original?.arrivalUtc, input.destinationTimeZone, input.told?.arrival ?? 0);

    let airportChange: ScheduleChangeResult['airportChange'] = null;
    if (known(input.previous.origin) && known(input.current.origin) && input.previous.origin!.toUpperCase() !== input.current.origin!.toUpperCase()) {
        airportChange = { which: 'origin', from: input.previous.origin!.toUpperCase(), to: input.current.origin!.toUpperCase() };
    } else if (known(input.previous.destination) && known(input.current.destination) && input.previous.destination!.toUpperCase() !== input.current.destination!.toUpperCase()) {
        airportChange = { which: 'destination', from: input.previous.destination!.toUpperCase(), to: input.current.destination!.toUpperCase() };
    }

    if (!departure && !arrival && !airportChange) return null;

    const size = (leg: LegChange | null) => (leg ? Math.abs(leg.originalShiftMinutes ?? leg.shiftMinutes) : -1);
    // The leg that is news to the user leads; between equals, the larger total shift.
    const news = (leg: LegChange | null) => Boolean(leg && isScheduleNews(leg.originalShiftMinutes ?? leg.shiftMinutes, leg.toldShiftMinutes));
    const departureLeads = news(departure) === news(arrival) ? size(departure) >= size(arrival) : news(departure);
    const primary = departureLeads ? departure : arrival;
    const dateChanged = [departure, arrival].some((leg) => leg && Math.abs(leg.shiftMinutes) >= DATE_CHANGE_MIN);
    return { primary, departure, arrival, airportChange, dateChanged };
}

/** The GuardianEvent `current` payload for a SCHEDULE_CHANGE (facts + structured evidence). */
export function scheduleEventPayload(result: ScheduleChangeResult): Record<string, unknown> {
    const leg = result.primary;
    return {
        part: leg?.part ?? 'departure',
        shiftMinutes: leg?.shiftMinutes ?? 0,
        originalShiftMinutes: leg?.originalShiftMinutes ?? null,
        previousShiftMinutes: leg?.previousShiftMinutes ?? null,
        toldShiftMinutes: leg?.toldShiftMinutes ?? 0,
        original: leg?.originalLocal ?? null,
        from: leg?.previousLocal ?? null,
        to: leg?.currentLocal ?? null,
        airportOrDateChanged: result.dateChanged || Boolean(result.airportChange),
        ...(result.airportChange ? { airportChange: result.airportChange } : {}),
        evidence: { departure: result.departure, arrival: result.arrival },
    };
}
