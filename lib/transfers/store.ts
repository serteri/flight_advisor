// lib/transfers/store.ts
//
// The only database access of the transfers module. Every owner-facing query
// carries the caller's userId in its WHERE clause; the one query without it is
// the driver view, which is keyed by the share token and selects only the
// fields a driver may see.

import type { Prisma, PrismaClient } from '@prisma/client';
import type { CapStore } from '@/lib/flightData/anonLookupCap';

export const OWNER_SELECT = {
    id: true, flightNumber: true, flightDate: true, guestName: true, driverName: true, driverPhone: true,
    pickupNote: true, origin: true, destination: true, destinationTimeZone: true, scheduledArrival: true,
    estimatedArrival: true, status: true, terminal: true, gate: true, delayMinutes: true, shareToken: true,
    lastCheckedAt: true, nextCheckAt: true, alertMessage: true, alertAt: true,
} satisfies Prisma.OpsFlightSelect;

// Public: no ids, no owner, no driver contact details.
export const SHARED_SELECT = {
    flightNumber: true, guestName: true, pickupNote: true, destination: true, destinationTimeZone: true,
    scheduledArrival: true, estimatedArrival: true, status: true, terminal: true, gate: true,
    delayMinutes: true, lastCheckedAt: true,
} satisfies Prisma.OpsFlightSelect;

export type OwnerFlight = Prisma.OpsFlightGetPayload<{ select: typeof OWNER_SELECT }>;
export type SharedFlight = Prisma.OpsFlightGetPayload<{ select: typeof SHARED_SELECT }>;
export type NewOpsFlight = Omit<Prisma.OpsFlightUncheckedCreateInput, 'id' | 'createdAt' | 'updatedAt'>;

export interface OpsFlightStore {
    /** The user's flights scheduled or now estimated to arrive after `since`. */
    listForUser(userId: string, since: Date): Promise<OwnerFlight[]>;
    create(data: NewOpsFlight): Promise<OwnerFlight>;
    /** False when no flight with this id belongs to the user. */
    deleteForUser(id: string, userId: string): Promise<boolean>;
    findByShareToken(token: string): Promise<SharedFlight | null>;
}

export function createOpsFlightStore(db: Pick<PrismaClient, 'opsFlight'>): OpsFlightStore {
    return {
        listForUser: (userId, since) =>
            db.opsFlight.findMany({
                where: { userId, OR: [{ scheduledArrival: { gte: since } }, { estimatedArrival: { gte: since } }] },
                orderBy: { scheduledArrival: 'asc' },
                select: OWNER_SELECT,
            }),
        create: (data) => db.opsFlight.create({ data, select: OWNER_SELECT }),
        deleteForUser: async (id, userId) => (await db.opsFlight.deleteMany({ where: { id, userId } })).count === 1,
        findByShareToken: (shareToken) => db.opsFlight.findUnique({ where: { shareToken }, select: SHARED_SELECT }),
    };
}

// Provider-call counters in ApiQuotaState, under the module's own keys.
export function createCapStore(db: Pick<PrismaClient, 'apiQuotaState'>): CapStore {
    return {
        takeSlot: async (provider, period, limit) => {
            await db.apiQuotaState.createMany({ data: [{ provider, period }], skipDuplicates: true });
            const taken = await db.apiQuotaState.updateMany({
                where: { provider, period, callsUsed: { lt: limit } },
                data: { callsUsed: { increment: 1 } },
            });
            return taken.count === 1;
        },
    };
}
