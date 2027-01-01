// lib/guardian/segmentSchedules.ts
//
// Adds the airport-local scheduled times (e.g. 18:15 -> 20:50) to stored segments.
// They are kept on the segment; the cached lookup is only a fallback for trips
// saved before that. Server only.

import { prisma } from '@/lib/prisma';
import type { FlightLegOption } from '@/lib/flightData/legs';
import { airportSchedule } from '@/lib/guardian/flightScheduleDisplay';

type SegmentForSchedule = {
    airlineCode: string;
    flightNumber: string;
    origin: string;
    destination: string;
    departureDate: Date;
    scheduledDepartureUtc: Date | string | null;
    scheduledArrivalUtc: Date | string | null;
    scheduledDepartureLocal?: string | null;
    scheduledArrivalLocal?: string | null;
};

export async function withLocalSchedules<T extends SegmentForSchedule>(segments: readonly T[]) {
    return Promise.all(segments.map(async (segment) => {
        const departureKnown = !segment.scheduledDepartureUtc || Boolean(segment.scheduledDepartureLocal);
        const arrivalKnown = !segment.scheduledArrivalUtc || Boolean(segment.scheduledArrivalLocal);
        if (departureKnown && arrivalKnown) {
            return {
                ...segment,
                scheduledDepartureLocal: segment.scheduledDepartureLocal ?? null,
                scheduledArrivalLocal: segment.scheduledArrivalLocal ?? null,
            };
        }
        const cache = await prisma.flightLookupCache.findUnique({
            where: {
                flightNumber_flightDate: {
                    flightNumber: `${segment.airlineCode}${segment.flightNumber}`.toUpperCase().replace(/\s/g, ''),
                    flightDate: segment.departureDate.toISOString().slice(0, 10),
                },
            },
            select: { options: true },
        }).catch(() => null);
        const options = Array.isArray(cache?.options) ? cache.options as unknown as FlightLegOption[] : [];
        const cached = airportSchedule(segment, options);
        return {
            ...segment,
            scheduledDepartureLocal: segment.scheduledDepartureLocal ?? cached.scheduledDepartureLocal,
            scheduledArrivalLocal: segment.scheduledArrivalLocal ?? cached.scheduledArrivalLocal,
        };
    }));
}
