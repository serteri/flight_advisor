// lib/guardian/segments.ts
//
// Pure rules for trips with more than one flight (connections, returns).

export const MAX_SEGMENTS_PER_TRIP = 4;
// A break longer than this is a stopover or a return, not a connection.
export const MAX_CONNECTION_HOURS = 24;

export interface LegTimes {
    origin: string;
    destination: string;
    departureDate: Date;
    scheduledDepartureUtc: Date | null;
    scheduledArrivalUtc: Date | null;
}

const code = (value: string) => value.trim().toUpperCase();
const HOUR_MS = 60 * 60 * 1000;

/** True when `next` continues the same journey as `previous` (a connection). */
export function isConnection(previous: LegTimes, next: LegTimes): boolean {
    if (code(previous.destination) !== code(next.origin) || code(previous.destination) === 'UNK') return false;
    const arrive = previous.scheduledArrivalUtc?.getTime() ?? previous.departureDate.getTime();
    const depart = next.scheduledDepartureUtc?.getTime() ?? next.departureDate.getTime();
    return depart - arrive <= MAX_CONNECTION_HOURS * HOUR_MS;
}

/** The connected run of legs that contains legs[index]. `legs` are in travel order. */
export function journeyAt<T extends LegTimes>(legs: readonly T[], index: number): T[] {
    let start = index;
    while (start > 0 && isConnection(legs[start - 1], legs[start])) start--;
    let end = index;
    while (end < legs.length - 1 && isConnection(legs[end], legs[end + 1])) end++;
    return legs.slice(start, end + 1);
}

export type NewLegProblem = 'TOO_MANY_LEGS' | 'UNVERIFIED_EXISTING_LEG' | 'OUT_OF_ORDER';

/** A leg can only be appended, after the last flight has landed. */
export function newLegProblem(existing: readonly LegTimes[], leg: LegTimes): NewLegProblem | null {
    if (existing.length >= MAX_SEGMENTS_PER_TRIP) return 'TOO_MANY_LEGS';
    const last = existing[existing.length - 1];
    if (!last) return null;
    if (!last.scheduledArrivalUtc || !leg.scheduledDepartureUtc) return 'UNVERIFIED_EXISTING_LEG';
    return leg.scheduledDepartureUtc.getTime() > last.scheduledArrivalUtc.getTime() ? null : 'OUT_OF_ORDER';
}

/** When a delay or cancellation affects the next connecting flight, say so plainly. */
export function onwardConnectionNote(input: {
    estimatedArrivalUtc: string | null;
    cancelled: boolean;
    next: { flightNumber: string; scheduledDepartureUtc: Date | null } | null;
}): string | null {
    const { next } = input;
    if (!next) return null;
    if (input.cancelled) return `This affects your connecting flight ${next.flightNumber}. Tell the airline you have a connection.`;
    if (!input.estimatedArrivalUtc || !next.scheduledDepartureUtc) return null;
    const spare = Math.round((next.scheduledDepartureUtc.getTime() - Date.parse(input.estimatedArrivalUtc)) / 60000);
    if (Number.isNaN(spare) || spare >= 90) return null;
    return spare <= 0
        ? `The new arrival time is after your connecting flight ${next.flightNumber} is scheduled to leave. Contact the airline about rebooking.`
        : `The new arrival leaves about ${spare} minutes before your connecting flight ${next.flightNumber} departs. Ask the airline whether the connection still works.`;
}

/** The first journey of a trip (the outbound): a return's last flight is not its "final destination". */
export function outboundJourney<T extends { origin: string; destination: string }>(legs: readonly T[]): T[] {
    const journey = legs.slice(0, 1);
    for (const leg of legs.slice(1)) {
        const previous = journey[journey.length - 1];
        if (code(leg.origin) !== code(previous.destination) || code(leg.destination) === code(legs[0].origin)) break;
        journey.push(leg);
    }
    return journey;
}
