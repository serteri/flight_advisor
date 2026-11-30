// lib/transfers/service.ts
//
// Use cases of the transfers module. Dependencies are injected so ownership,
// access and error handling are testable without a database or the provider.

import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { NormalizedFlight } from '@/lib/flightData/aerodatabox';
import type { FlightLookupErrorCode, FlightMovementsResult } from '@/lib/flightData/client';
import type { CheckKind } from '@/lib/flightData/quotaPolicy';
import { validateFlightDate } from '@/lib/flights/flightDateRule';
import { parseFlightNumber } from '@/lib/flights/flightNumber';
import { dayBucket, localDay, type DayBucket } from '@/lib/transfers/display';
import type { OpsCapDecision } from '@/lib/transfers/lookupCap';
import { nextCheckAt } from '@/lib/transfers/schedule';
import { deriveArrival } from '@/lib/transfers/status';
import type { OpsFlightStore, OwnerFlight, SharedFlight } from '@/lib/transfers/store';

const HOUR_MS = 60 * 60 * 1000;
// A driver link stops working this long after the arrival, so a forwarded link
// does not expose a guest's name and pickup details for ever.
export const SHARE_LINK_TTL_MS = 48 * HOUR_MS;
const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export interface TransfersDeps {
    store: OpsFlightStore;
    lookup: (flightNumber: string, date: string, kind: CheckKind) => Promise<FlightMovementsResult>;
    reserveLookup: (userId: string, now: Date) => Promise<OpsCapDecision>;
    /** Asks for the refresh job to run at these times. Must not throw. */
    scheduleWakes?: (times: Date[], now: Date) => Promise<void>;
    now?: () => Date;
}

const optionalText = (max: number) =>
    z.string().trim().max(max).nullish().transform((v) => v || null);

export const NewFlightSchema = z.object({
    flightNumber: z.string().trim().min(1).max(12),
    flightDate: z.string().trim(),
    guestName: z.string().trim().min(1).max(80),
    driverName: optionalText(80),
    driverPhone: optionalText(40),
    pickupNote: optionalText(500),
    arrivalAirport: z.string().trim().toUpperCase().regex(/^([A-Z]{3})?$/).nullish().transform((v) => v || null),
});

export type ServiceFailure = { ok: false; httpStatus: number; code: string; error: string; airports?: string[] };

const fail = (httpStatus: number, code: string, error: string, airports?: string[]): ServiceFailure =>
    ({ ok: false, httpStatus, code, error, ...(airports ? { airports } : {}) });

const LOOKUP_FAILURES: Record<FlightLookupErrorCode, ServiceFailure> = {
    INVALID_FLIGHT_NUMBER: fail(400, 'INVALID_FLIGHT_NUMBER', 'That flight number is not valid.'),
    NOT_FOUND: fail(404, 'NOT_FOUND', 'No flight found for that number and date.'),
    QUOTA_BLOCKED: fail(503, 'QUOTA_BLOCKED', 'Flight lookups are temporarily paused. Please try again later.'),
    MISSING_CREDENTIALS: fail(503, 'UNAVAILABLE', 'Flight lookup is unavailable right now.'),
    HTTP_ERROR: fail(502, 'PROVIDER_ERROR', 'The flight data provider returned an error. Please try again.'),
    EXCEPTION: fail(502, 'PROVIDER_ERROR', 'The flight data provider could not be reached. Please try again.'),
};

// Which leg the guest arrives on. Several destinations need the user's choice;
// among repeats of one route the leg arriving on the entered date wins.
function pickArrivalLeg(
    flights: NormalizedFlight[],
    arrivalAirport: string | null,
    date: string,
): NormalizedFlight | ServiceFailure {
    const airports = [...new Set(flights.map((f) => f.destination.iata).filter((a): a is string => Boolean(a)))];
    let candidates = flights;
    if (arrivalAirport) {
        candidates = flights.filter((f) => f.destination.iata === arrivalAirport);
        if (candidates.length === 0) {
            return fail(422, 'AIRPORT_MISMATCH', `This flight does not arrive at ${arrivalAirport}.`, airports);
        }
    } else if (airports.length > 1) {
        return fail(409, 'CHOOSE_ARRIVAL_AIRPORT', `This flight number lands at ${airports.join(' and ')}. Enter the arrival airport.`, airports);
    }
    const onDate = candidates.find((f) => f.scheduledArrivalUtc
        && localDay(new Date(f.scheduledArrivalUtc), f.destination.timeZone ?? null) === date);
    return onDate ?? candidates[0];
}

export async function addOpsFlight(
    deps: TransfersDeps,
    userId: string,
    input: unknown,
): Promise<{ ok: true; flight: OwnerFlight } | ServiceFailure> {
    const now = deps.now?.() ?? new Date();
    const parsed = NewFlightSchema.safeParse(input);
    if (!parsed.success) {
        const field = parsed.error.issues[0]?.path.join('.') || 'request';
        return fail(400, 'INVALID_INPUT', `Please check the field: ${field}.`);
    }
    const data = parsed.data;
    const flightNumber = parseFlightNumber(data.flightNumber)?.full;
    if (!flightNumber) return LOOKUP_FAILURES.INVALID_FLIGHT_NUMBER;
    if (!validateFlightDate(data.flightDate, now).ok) {
        return fail(400, 'INVALID_DATE', 'Enter a date from yesterday up to 330 days ahead.');
    }

    const slot = await deps.reserveLookup(userId, now);
    if (slot === 'USER_DAILY_LIMIT') return fail(429, slot, 'You have reached today\'s limit for adding flights.');
    if (slot !== 'OK') return fail(429, slot, 'Flight lookups for this month are used up. Please contact support.');

    // REGISTRATION: one lookup when a flight is first tracked.
    const result = await deps.lookup(flightNumber, data.flightDate, 'REGISTRATION');
    if (!result.ok) return LOOKUP_FAILURES[result.code];

    const leg = pickArrivalLeg(result.flights, data.arrivalAirport, data.flightDate);
    if ('ok' in leg) return leg;

    const arrival = deriveArrival(leg);
    if (!arrival.scheduledArrival) {
        return fail(422, 'NO_ARRIVAL_TIME', 'The provider has no arrival time for this flight yet.');
    }

    const expectedArrival = arrival.estimatedArrival ?? arrival.scheduledArrival;
    const flight = await deps.store.create({
        userId,
        flightNumber,
        flightDate: data.flightDate,
        guestName: data.guestName,
        driverName: data.driverName,
        driverPhone: data.driverPhone,
        pickupNote: data.pickupNote,
        origin: leg.origin.iata,
        destination: leg.destination.iata,
        destinationTimeZone: leg.destination.timeZone ?? null,
        scheduledArrival: arrival.scheduledArrival,
        estimatedArrival: arrival.estimatedArrival,
        status: arrival.status,
        terminal: leg.arrivalTerminal,
        gate: leg.arrivalGate,
        delayMinutes: arrival.delayMinutes,
        shareToken: randomBytes(32).toString('base64url'),
        lastCheckedAt: now,
        alertedArrival: expectedArrival,
        nextCheckAt: nextCheckAt({ expectedArrival, status: arrival.status, refreshCount: 0, now }),
    });
    if (flight.nextCheckAt) await deps.scheduleWakes?.([flight.nextCheckAt], now);
    return { ok: true, flight };
}

export type BoardFlight = OwnerFlight & { bucket: Exclude<DayBucket, 'PAST'> };

const arrivalOf = (f: { scheduledArrival: Date; estimatedArrival: Date | null }) =>
    f.estimatedArrival ?? f.scheduledArrival;

/** Today's, tomorrow's and later arrivals of one user, sorted by arrival time. */
export async function listBoard(deps: Pick<TransfersDeps, 'store' | 'now'>, userId: string): Promise<BoardFlight[]> {
    const now = deps.now?.() ?? new Date();
    // Wide enough for "today" in any time zone; the buckets do the exact cut.
    const flights = await deps.store.listForUser(userId, new Date(now.getTime() - 48 * HOUR_MS));
    return flights
        .flatMap((f) => {
            const bucket = dayBucket(arrivalOf(f), f.destinationTimeZone, now);
            return bucket === 'PAST' ? [] : [{ ...f, bucket }];
        })
        .sort((a, b) => arrivalOf(a).getTime() - arrivalOf(b).getTime());
}

export async function removeOpsFlight(deps: Pick<TransfersDeps, 'store'>, userId: string, id: string): Promise<boolean> {
    if (!userId || !id) return false;
    return deps.store.deleteForUser(id, userId);
}

export async function getSharedFlight(
    deps: Pick<TransfersDeps, 'store' | 'now'>,
    token: string,
): Promise<SharedFlight | null> {
    if (!SHARE_TOKEN_RE.test(token)) return null;
    const flight = await deps.store.findByShareToken(token);
    if (!flight) return null;
    const now = deps.now?.() ?? new Date();
    return now.getTime() - arrivalOf(flight).getTime() > SHARE_LINK_TTL_MS ? null : flight;
}
