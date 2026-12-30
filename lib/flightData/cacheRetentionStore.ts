// Prisma-backed storage for lib/flightData/cacheRetention.ts.

import { prisma } from '@/lib/prisma';
import { LIVE_TRIP_STATUSES, type CacheRetentionDeps } from '@/lib/flightData/cacheRetention';

export const prismaCacheRetentionDeps: CacheRetentionDeps = {
    findOlderThan: (cutoff) => prisma.flightLookupCache.findMany({
        where: { fetchedAt: { lt: cutoff } },
        select: { id: true, flightNumber: true, flightDate: true },
        take: 500,
        orderBy: { fetchedAt: 'asc' },
    }),
    findLiveTripKeys: async () => {
        const segments = await prisma.flightSegment.findMany({
            where: { trip: { status: { in: [...LIVE_TRIP_STATUSES] } } },
            select: { airlineCode: true, flightNumber: true, departureDate: true },
        });
        return segments.map((s) => ({
            flightNumber: `${s.airlineCode}${s.flightNumber}`,
            flightDate: s.departureDate.toISOString().slice(0, 10),
        }));
    },
    // fetchedAt is checked again so a row refreshed since the read survives.
    deleteRows: async (ids, cutoff) =>
        (await prisma.flightLookupCache.deleteMany({ where: { id: { in: ids }, fetchedAt: { lt: cutoff } } })).count,
};
