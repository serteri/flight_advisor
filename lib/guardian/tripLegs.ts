// lib/guardian/tripLegs.ts
//
// Add or remove a connecting / return flight on the signed-in user's own trip.
// Route and times come only from the server's verified lookup cache.

import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { isOwnedBy } from '@/lib/auth/ownership';
import { parseFlightNumber } from '@/lib/flights/flightNumber';
import { validateFlightDate } from '@/lib/flights/flightDateRule';
import { getLookupCache } from '@/lib/flightData/formLookupStore';
import { resolveMonitorSelection } from '@/lib/guardian/monitorSelection';
import { newLegProblem } from '@/lib/guardian/segments';
import { replanTripChecks } from '@/lib/guardian/tripLifecycle';
import { cancelPendingChecks } from '@/lib/guardian/scheduler';
import { resolveTripSchedule } from '@/lib/guardian/checkpoints';

export type LegResult = { ok: true } | { ok: false; status: number; code: string; error: string };

const fail = (status: number, code: string, error: string): LegResult => ({ ok: false, status, code, error });
const NOT_FOUND = () => fail(404, 'TRIP_NOT_FOUND', 'Trip not found');

const routeLabelFor = (legs: Array<{ origin: string; destination: string }>) =>
    legs.reduce((label, leg, i) =>
        i === 0 ? `${leg.origin} ➝ ${leg.destination}`
            : `${label}${legs[i - 1].destination === leg.origin ? '' : ` | ${leg.origin}`} ➝ ${leg.destination}`, '');

// Runs under the same lease as the checks, so a check never sees half a change.
async function withOwnTrip(tripId: string, userId: string, work: () => Promise<LegResult>): Promise<LegResult> {
    const trip = await prisma.monitoredTrip.findUnique({ where: { id: tripId }, select: { userId: true } });
    if (!isOwnedBy(trip, userId)) return NOT_FOUND();
    const now = new Date();
    const leaseId = randomUUID();
    const leased = await prisma.monitoredTrip.updateMany({
        where: { id: tripId, OR: [{ processingLeaseExpiresAt: null }, { processingLeaseExpiresAt: { lte: now } }] },
        data: { processingLeaseId: leaseId, processingLeaseExpiresAt: new Date(now.getTime() + 60_000) },
    });
    if (leased.count === 0) return fail(409, 'TRIP_BUSY', 'This trip is being checked. Try again in a minute.');
    try {
        return await work();
    } finally {
        await prisma.monitoredTrip.updateMany({ where: { id: tripId, processingLeaseId: leaseId }, data: { processingLeaseId: null, processingLeaseExpiresAt: null } });
    }
}

const loadLegs = (tripId: string) => prisma.flightSegment.findMany({ where: { tripId }, orderBy: { segmentOrder: 'asc' } });

export function addTripLeg(tripId: string, userId: string, input: { flightNumber?: unknown; date?: unknown; legKey?: unknown }): Promise<LegResult> {
    return withOwnTrip(tripId, userId, async () => {
        const parsed = parseFlightNumber(typeof input.flightNumber === 'string' ? input.flightNumber.trim() : '');
        if (!parsed) return fail(400, 'INVALID_FLIGHT', 'Invalid flight number format');
        const date = typeof input.date === 'string' ? input.date.trim() : '';
        const dateCheck = validateFlightDate(date);
        if (!dateCheck.ok) return fail(400, dateCheck.code, 'Invalid flight date');

        const trip = await prisma.monitoredTrip.findUnique({ where: { id: tripId }, select: { status: true } });
        if (trip?.status !== 'ACTIVE') return fail(409, 'TRIP_NOT_ACTIVE', 'Flights can only be added to a monitored trip');

        const selection = resolveMonitorSelection({
            cache: await getLookupCache(parsed.full, date),
            date,
            departureDate: dateCheck.date,
            legKey: typeof input.legKey === 'string' ? input.legKey : null,
        });
        if (!selection.ok) return fail(400, selection.code, 'Look up the flight again and choose it from the list');
        const verified = selection.segment;

        const legs = await loadLegs(tripId);
        const problem = newLegProblem(legs, {
            origin: verified.origin, destination: verified.destination, departureDate: dateCheck.date,
            scheduledDepartureUtc: verified.scheduledDepartureUtc ?? null, scheduledArrivalUtc: verified.scheduledArrivalUtc ?? null,
        });
        if (problem) return fail(400, problem, {
            TOO_MANY_LEGS: 'A trip can have at most 4 flights',
            UNVERIFIED_EXISTING_LEG: 'The previous flight has no confirmed times yet',
            OUT_OF_ORDER: 'Add flights in travel order: this one departs before the previous one lands',
        }[problem]);

        const segment = await prisma.flightSegment.create({
            data: {
                tripId,
                segmentOrder: (legs[legs.length - 1]?.segmentOrder ?? -1) + 1,
                airlineCode: parsed.airlineCode,
                flightNumber: parsed.number,
                origin: verified.origin,
                destination: verified.destination,
                departureDate: dateCheck.date,
                arrivalDate: verified.arrivalDate,
                scheduledDepartureUtc: verified.scheduledDepartureUtc,
                scheduledArrivalUtc: verified.scheduledArrivalUtc,
                scheduledDepartureLocal: verified.scheduledDepartureLocal,
                scheduledArrivalLocal: verified.scheduledArrivalLocal,
            },
        });
        try {
            await replanTripChecks(tripId, resolveTripSchedule(segment), new Date(), { segmentId: segment.id });
        } catch (error) {
            // Never keep a flight that nothing will check.
            await prisma.flightSegment.delete({ where: { id: segment.id } });
            throw error;
        }
        await prisma.monitoredTrip.update({ where: { id: tripId }, data: { routeLabel: routeLabelFor([...legs, segment]) } });
        return { ok: true };
    });
}

export function removeTripLeg(tripId: string, userId: string, segmentId: string): Promise<LegResult> {
    return withOwnTrip(tripId, userId, async () => {
        const legs = await loadLegs(tripId);
        const index = legs.findIndex((leg) => leg.id === segmentId);
        if (index < 0) return NOT_FOUND();
        if (index === 0) return fail(400, 'FIRST_LEG', 'The first flight cannot be removed. Remove the trip instead.');

        await cancelPendingChecks(tripId, { segment: { id: segmentId, isFirst: false } });
        await prisma.flightSegment.delete({ where: { id: segmentId } });
        const rest = legs.filter((leg) => leg.id !== segmentId);
        // Re-plans the first flight, which also moves the trip's end back.
        await replanTripChecks(tripId, resolveTripSchedule(rest[0]), new Date(), { segmentId: rest[0].id });
        await prisma.monitoredTrip.update({ where: { id: tripId }, data: { routeLabel: routeLabelFor(rest) } });
        return { ok: true };
    });
}
