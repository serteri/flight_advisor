// lib/guardian/ensureScheduled.ts
//
// Safety net for "ACTIVE but never checked". Scheduling runs right after a trip
// is created or confirmed; if it fails there, nothing else would ever look at
// the trip. The daily publish-due run calls this to repair it.
//
// Only trips that came through a supported intake (confirmed by email, or with
// a server-verified leg) are picked up, so old rows from retired routes are not
// silently activated.

import { prisma } from '@/lib/prisma';
import { initializeTripMonitoring } from '@/lib/guardian/tripLifecycle';

const LOOKBACK_MS = 2 * 24 * 60 * 60 * 1000;
const BATCH = 50;

export interface EnsureScheduledDeps {
    findUnscheduled(departingAfter: Date, take: number): Promise<{ id: string; updatedAt: Date }[]>;
    /** Atomic: false when another run got there first (the schedule can fire twice). */
    claim(trip: { id: string; updatedAt: Date }, now: Date): Promise<boolean>;
    initialize(tripId: string, now: Date): Promise<void>;
}

const defaultDeps: EnsureScheduledDeps = {
    findUnscheduled: (departingAfter, take) =>
        prisma.monitoredTrip.findMany({
            where: {
                status: 'ACTIVE',
                OR: [{ confirmedAt: { not: null } }, { flightVerifiedAt: { not: null } }],
                segments: { some: { departureDate: { gte: departingAfter } } },
                scheduledChecks: { none: { status: { in: ['SCHEDULED', 'DONE'] } } },
            },
            select: { id: true, updatedAt: true },
            take,
        }),
    claim: async ({ id, updatedAt }, now) =>
        (await prisma.monitoredTrip.updateMany({ where: { id, updatedAt }, data: { nextCheckAt: now } })).count === 1,
    initialize: initializeTripMonitoring,
};

export async function ensureActiveTripsScheduled(now = new Date(), deps: EnsureScheduledDeps = defaultDeps) {
    const trips = await deps.findUnscheduled(new Date(now.getTime() - LOOKBACK_MS), BATCH);
    let repaired = 0;
    for (const trip of trips) {
        const { id } = trip;
        try {
            if (!(await deps.claim(trip, now))) continue;
            await deps.initialize(id, now);
            repaired++;
        } catch (error) {
            console.error(`[EnsureScheduled] Could not schedule trip ${id}:`, error);
        }
    }
    if (trips.length) console.warn(`[EnsureScheduled] ${trips.length} active trip(s) had no checks; repaired ${repaired}`);
    return { found: trips.length, repaired };
}
