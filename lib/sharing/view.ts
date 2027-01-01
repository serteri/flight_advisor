// lib/sharing/view.ts
//
// What a share link may reveal. Every field is listed here and copied one by
// one: never spread a database record into this. Not exposed: names, emails,
// booking reference, passengers, seats, cabin, prices, the route label, or any
// database id. Stored data only, no provider calls.

import { flightState, type FlightState } from '@/lib/guardian/tripPresentation';
import { isConnection } from '@/lib/guardian/segments';
import { hashToken, isTokenShape } from '@/lib/sharing/shares';

export interface SharedSegment {
    airlineCode: string;
    flightNumber: string;
    origin: string;
    destination: string;
    departureDate: Date;
    scheduledDepartureUtc: Date | null;
    scheduledArrivalUtc: Date | null;
    scheduledDepartureLocal?: string | null;
    scheduledArrivalLocal?: string | null;
    monitorState?: unknown;
}

interface Observation {
    status?: string | null;
    delayMinutes?: number | null;
    dataQuality?: string | null;
    departureGate?: string | null;
    departureTerminal?: string | null;
    arrivalTerminal?: string | null;
    arrivalGate?: string | null;
    snapshotAt?: Date | string | null;
}

export interface SharedSource {
    status: string;
    lastCheckedAt: Date | null;
    snapshot: Observation | null;
    segments: SharedSegment[]; // in travel order
}

export type Airport = (iata: string) => { name: string; city: string } | null;

export interface SharedFlight {
    airline: string;
    flight: string;
    date: string;
    from: { code: string; city: string; airport: string | null };
    to: { code: string; city: string; airport: string | null };
    departure: { local: string | null; utc: string | null };
    arrival: { local: string | null; utc: string | null };
    status: FlightState;
    delayMinutes: number;
    departureTerminal: string | null;
    departureGate: string | null;
    arrivalTerminal: string | null;
    arrivalGate: string | null;
    checkedAt: string | null;
    /** Minutes at the airport before this flight when it continues the previous one. */
    connectionMinutes: number | null;
}

const known = (code: string) => /^[A-Z]{3}$/.test(code) && code !== 'UNK';

export function toSharedFlights(trip: SharedSource, airports: Airport, airlineName: (code: string) => string): SharedFlight[] {
    return trip.segments.map((segment, index) => {
        // The first flight's observed state is the trip snapshot; later ones keep their own.
        const stored = (index === 0 ? trip.snapshot : segment.monitorState) as Observation | null | undefined;
        const checked = index === 0 ? trip.lastCheckedAt : stored?.snapshotAt ?? null;
        const status = flightState({ status: trip.status, lastCheckedAt: checked, snapshot: stored ?? null });
        const verified = status !== 'NOT_VERIFIED';
        const place = (code: string) => {
            const airport = known(code) ? airports(code) : null;
            return { code: known(code) ? code : '', city: airport?.city || (known(code) ? code : ''), airport: airport?.name ?? null };
        };
        const previous = trip.segments[index - 1];
        const connects = previous && isConnection(previous, segment) && previous.scheduledArrivalUtc && segment.scheduledDepartureUtc;

        return {
            airline: airlineName(segment.airlineCode),
            flight: `${segment.airlineCode}${segment.flightNumber}`,
            date: segment.departureDate.toISOString().slice(0, 10),
            from: place(segment.origin),
            to: place(segment.destination),
            departure: { local: segment.scheduledDepartureLocal ?? null, utc: segment.scheduledDepartureUtc?.toISOString() ?? null },
            arrival: { local: segment.scheduledArrivalLocal ?? null, utc: segment.scheduledArrivalUtc?.toISOString() ?? null },
            status,
            delayMinutes: verified ? stored?.delayMinutes ?? 0 : 0,
            departureTerminal: verified ? stored?.departureTerminal ?? null : null,
            departureGate: verified ? stored?.departureGate ?? null : null,
            arrivalTerminal: verified ? stored?.arrivalTerminal ?? null : null,
            arrivalGate: verified ? stored?.arrivalGate ?? null : null,
            checkedAt: verified && checked ? new Date(checked).toISOString() : null,
            connectionMinutes: connects
                ? Math.round((segment.scheduledDepartureUtc!.getTime() - previous.scheduledArrivalUtc!.getTime()) / 60000)
                : null,
        };
    });
}

export interface ShareReadDb {
    tripShare: { findFirst(args: object): Promise<unknown> };
}

/** null for a malformed, unknown, expired or revoked link: the caller cannot tell which. */
export async function readSharedTrip(db: ShareReadDb, token: unknown, ownerAllowed: (email: string | null) => boolean, now: Date = new Date()): Promise<{ trip: SharedSource; expiresAt: Date } | null> {
    if (!isTokenShape(token)) return null;
    const share = (await db.tripShare.findFirst({
        where: { tokenHash: hashToken(token), revokedAt: null, expiresAt: { gt: now } },
        select: {
            expiresAt: true,
            trip: {
                select: {
                    status: true,
                    lastCheckedAt: true,
                    user: { select: { email: true } }, // access check only, never shown
                    snapshot: {
                        select: {
                            status: true, delayMinutes: true, dataQuality: true, departureGate: true, departureTerminal: true,
                            arrivalGate: true, arrivalTerminal: true,
                        },
                    },
                    segments: {
                        orderBy: { segmentOrder: 'asc' },
                        select: {
                            airlineCode: true, flightNumber: true, origin: true, destination: true, departureDate: true,
                            scheduledDepartureUtc: true, scheduledArrivalUtc: true, monitorState: true,
                        },
                    },
                },
            },
        },
    })) as { expiresAt: Date; trip: SharedSource & { user: { email: string | null } } } | null;
    return share && ownerAllowed(share.trip.user.email) ? { trip: share.trip, expiresAt: share.expiresAt } : null;
}
