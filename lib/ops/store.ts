// lib/ops/store.ts
//
// Prisma-backed storage for the ops module. Needs the OpsFlight table
// (docs/ops_schema_ops_flights.sql). Every read or write of a user's data
// carries the userId; the only unscoped read is the share-token lookup.

import { prisma } from '@/lib/prisma';
import type { CapStore } from '@/lib/flightData/anonLookupCap';
import type { OpsCreateData, OpsRecord, OpsStore } from '@/lib/ops/api';
import { CLAIM_LEASE_MS, leaseMarker, type CheckableFlight, type CheckPatch, type CheckStore } from '@/lib/ops/check';
import { dueWindow, type PendingCheckpoint } from '@/lib/ops/publishDue';
import type { ShareRecord, ShareStore } from '@/lib/ops/shareView';
import { createOpsLimits } from '@/lib/ops/limits';

export const prismaOpsStore: OpsStore = {
    create: (data: OpsCreateData) => prisma.opsFlight.create({ data }) as Promise<OpsRecord>,

    listForUser: (userId, fromDate, toDate) =>
        prisma.opsFlight.findMany({
            where: { userId, flightDate: { gte: fromDate, lte: toDate } },
            orderBy: { scheduledArrival: 'asc' },
        }) as Promise<OpsRecord[]>,

    deleteOwned: async (id, userId) => (await prisma.opsFlight.deleteMany({ where: { id, userId } })).count === 1,

    countCreatedSince: (userId, since) => prisma.opsFlight.count({ where: { userId, createdAt: { gte: since } } }),

    countFromDate: (userId, fromDate) => prisma.opsFlight.count({ where: { userId, flightDate: { gte: fromDate } } }),

    // "Refresh now": one conditional UPDATE decides, so two quick clicks cannot both pass.
    claimManualRefresh: async (id, userId, now, gapMs) => {
        const claimed = await prisma.opsFlight.updateMany({
            where: { id, userId, OR: [{ lastManualRefreshAt: null }, { lastManualRefreshAt: { lte: new Date(now.getTime() - gapMs) } }] },
            data: { lastManualRefreshAt: now },
        });
        if (claimed.count === 1) return { status: 'CLAIMED' };
        const row = await prisma.opsFlight.findFirst({ where: { id, userId }, select: { lastManualRefreshAt: true } });
        if (!row) return { status: 'NOT_FOUND' };
        return { status: 'TOO_SOON', availableAt: new Date((row.lastManualRefreshAt ?? now).getTime() + gapMs) };
    },

    // Provider facts only (no guest, driver or owner data) from a recent lookup of the same flight.
    findFreshSnapshot: async (flightNumber, flightDate, arrivalAirport, since, excludeId) => {
        const row = await prisma.opsFlight.findFirst({
            where: {
                flightNumber, flightDate, lastCheckedAt: { gte: since }, status: { not: 'UNKNOWN' },
                ...(arrivalAirport ? { destination: arrivalAirport } : {}),
                ...(excludeId ? { id: { not: excludeId } } : {}),
            },
            orderBy: { lastCheckedAt: 'desc' },
        });
        if (!row?.lastCheckedAt) return null;
        return {
            checkedAt: row.lastCheckedAt,
            origin: row.origin, destination: row.destination, scheduledArrival: row.scheduledArrival,
            estimatedArrival: row.estimatedArrival, status: row.status, terminal: row.terminal,
            gate: row.gate, delayMinutes: row.delayMinutes,
        };
    },
};

export const prismaCheckStore: CheckStore = {
    findForCheck: async (id): Promise<CheckableFlight | null> => {
        const row = await prisma.opsFlight.findUnique({ where: { id }, include: { user: { select: { email: true } } } });
        if (!row) return null;
        const { user, ...flight } = row;
        return { ...(flight as OpsRecord), ownerEmail: user.email };
    },
    claimCheck: async (id, runAt, now) => {
        const lease = leaseMarker(runAt);
        const claimed = await prisma.opsFlight.updateMany({
            where: { id, OR: [{ nextCheckAt: runAt }, { nextCheckAt: lease, updatedAt: { lte: new Date(now.getTime() - CLAIM_LEASE_MS) } }] },
            data: { nextCheckAt: lease },
        });
        if (claimed.count === 1) return 'CLAIMED';
        return (await prisma.opsFlight.count({ where: { id, nextCheckAt: lease } })) === 1 ? 'BUSY' : 'STALE';
    },
    releaseClaim: async (id, runAt) => {
        await prisma.opsFlight.updateMany({ where: { id, nextCheckAt: leaseMarker(runAt) }, data: { nextCheckAt: runAt } });
    },
    findFreshSnapshot: (flightNumber, flightDate, arrivalAirport, since, excludeId) =>
        prismaOpsStore.findFreshSnapshot(flightNumber, flightDate, arrivalAirport, since, excludeId),
    // updateMany: a flight deleted mid-check is a no-op, not an error.
    saveCheck: async (id, patch: CheckPatch) => {
        await prisma.opsFlight.updateMany({
            where: { id },
            data: {
                nextCheckAt: patch.nextCheckAt,
                ...(patch.snapshot ? { ...patch.snapshot } : {}),
                ...(patch.lastCheckedAt ? { lastCheckedAt: patch.lastCheckedAt } : {}),
                ...(patch.alerted
                    ? { lastAlertStatus: patch.alerted.status, lastAlertDelayMinutes: patch.alerted.delayMinutes, lastAlertedAt: patch.alerted.at }
                    : {}),
            },
        });
    },
};

export const prismaPublishDueStore = {
    /** Pending checkpoints that are overdue or have just entered QStash's delay window. */
    findDueCandidates: async (now: Date): Promise<PendingCheckpoint[]> => {
        const { overdueBefore, windowFrom, windowTo } = dueWindow(now);
        const rows = await prisma.opsFlight.findMany({
            where: {
                nextCheckAt: { not: null },
                OR: [{ nextCheckAt: { lt: overdueBefore } }, { nextCheckAt: { gt: windowFrom, lte: windowTo } }],
            },
            select: { id: true, nextCheckAt: true },
            orderBy: { nextCheckAt: 'asc' },
            take: 500,
        });
        return rows.map((r) => ({ id: r.id, nextCheckAt: r.nextCheckAt! }));
    },
    drop: async (id: string, nextCheckAt: Date) => {
        await prisma.opsFlight.updateMany({ where: { id, nextCheckAt }, data: { nextCheckAt: null } });
    },
};

export const prismaShareStore: ShareStore = {
    // Select only what the driver view may show: the owner's data never leaves the query.
    findByShareToken: (token): Promise<ShareRecord | null> =>
        prisma.opsFlight.findUnique({
            where: { shareToken: token },
            select: {
                flightNumber: true, flightDate: true, guestName: true, pickupNote: true, origin: true, destination: true,
                scheduledArrival: true, estimatedArrival: true, status: true, terminal: true, gate: true,
                delayMinutes: true, lastCheckedAt: true,
            },
        }),
};

// Provider-call and message counters in ApiQuotaState, under the module's own keys.
const capStore: CapStore = {
    takeSlot: async (provider, period, limit) => {
        await prisma.apiQuotaState.createMany({ data: [{ provider, period }], skipDuplicates: true });
        const taken = await prisma.apiQuotaState.updateMany({
            where: { provider, period, callsUsed: { lt: limit } },
            data: { callsUsed: { increment: 1 } },
        });
        return taken.count === 1;
    },
};

export const opsLimits = createOpsLimits(capStore);
