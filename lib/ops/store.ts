// lib/ops/store.ts
//
// Prisma-backed storage for the ops module. Needs the OpsFlight table
// (docs/ops_schema_ops_flights.sql). Every read or write of a user's data
// carries the userId; the only unscoped read is the share-token lookup.

import { prisma } from '@/lib/prisma';
import type { OpsCreateData, OpsRecord, OpsStore } from '@/lib/ops/api';
import type { ShareRecord, ShareStore } from '@/lib/ops/shareView';
import type { OpsSnapshot } from '@/lib/ops/status';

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

    // Provider facts only (no guest, driver or owner data) from a recent lookup of the same flight.
    findFreshSnapshot: async (flightNumber, flightDate, arrivalAirport, since): Promise<OpsSnapshot | null> => {
        const row = await prisma.opsFlight.findFirst({
            where: {
                flightNumber, flightDate, lastCheckedAt: { gte: since }, status: { not: 'UNKNOWN' },
                ...(arrivalAirport ? { destination: arrivalAirport } : {}),
            },
            orderBy: { lastCheckedAt: 'desc' },
        });
        if (!row) return null;
        return {
            origin: row.origin, destination: row.destination, scheduledArrival: row.scheduledArrival,
            estimatedArrival: row.estimatedArrival, status: row.status, terminal: row.terminal,
            gate: row.gate, delayMinutes: row.delayMinutes,
        };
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
