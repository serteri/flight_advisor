// Copies airport-local scheduled times from FlightLookupCache onto existing flight
// segments, so the cache can expire without blanking past trips.
//
//   npx tsx scripts/backfill-local-schedules.ts          # print only
//   npx tsx scripts/backfill-local-schedules.ts --apply  # write empty fields
//
// Needs docs/sql/flight_segment_local_times.sql applied first. Deletes nothing.

import { prisma } from '@/lib/prisma';
import { withLocalSchedules } from '@/lib/guardian/segmentSchedules';

async function main() {
    const apply = process.argv.includes('--apply');
    const segments = await prisma.flightSegment.findMany({
        where: {
            OR: [
                { scheduledDepartureUtc: { not: null }, scheduledDepartureLocal: null },
                { scheduledArrivalUtc: { not: null }, scheduledArrivalLocal: null },
            ],
        },
    });
    let written = 0;
    let unresolved = 0;
    for (const filled of await withLocalSchedules(segments)) {
        const { id, scheduledDepartureLocal: dep, scheduledArrivalLocal: arr } = filled;
        const before = segments.find((s) => s.id === id)!;
        const data = {
            ...(!before.scheduledDepartureLocal && dep ? { scheduledDepartureLocal: dep } : {}),
            ...(!before.scheduledArrivalLocal && arr ? { scheduledArrivalLocal: arr } : {}),
        };
        if ((before.scheduledDepartureUtc && !dep) || (before.scheduledArrivalUtc && !arr)) unresolved += 1;
        if (!Object.keys(data).length) continue;
        console.log(`${id} ${before.airlineCode}${before.flightNumber} ${before.departureDate.toISOString().slice(0, 10)}`, data);
        if (apply) {
            await prisma.flightSegment.update({ where: { id }, data });
            written += 1;
        }
    }
    console.log(`${segments.length} segments missing a local time, ${written} written, ${unresolved} still unresolved${apply ? '' : ' (print only)'}`);
}

main().finally(() => prisma.$disconnect());
