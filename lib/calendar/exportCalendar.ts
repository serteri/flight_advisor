// lib/calendar/exportCalendar.ts
//
// Ownership check and assembly for the .ics download. The database and the
// local-time lookup are passed in.

import { buildCalendar } from '@/lib/calendar/ics';
import { flightEvents, type CalendarSegment, type CalendarTrip } from '@/lib/calendar/flightEvents';
import { toAppLocale } from '@/lib/i18n/appLocale';
import { findPassportAirport } from '@/lib/passport/load';

interface StoredSegment extends CalendarSegment {
    departureDate: Date;
}

interface CalendarDb {
    monitoredTrip: { findFirst(args: object): Promise<unknown> };
}

type Result =
    | { ok: true; body: string; filename: string }
    | { ok: false; status: 404 | 422; error: string };

export async function exportCalendar(
    input: { tripId: string; userId: string; segmentId?: string | null; locale?: string | null },
    deps: { db: CalendarDb; localTimes: (segments: readonly StoredSegment[]) => Promise<StoredSegment[]>; now?: Date },
): Promise<Result> {
    const missing = { ok: false, status: 404, error: 'Trip not found' } as const;
    // Prisma ignores an undefined filter, which would match someone else's trip.
    if (!input.userId || !input.tripId) return missing;

    const trip = (await deps.db.monitoredTrip.findFirst({
        // Not found and not yours look identical, so ids cannot be probed.
        where: { id: input.tripId, userId: input.userId },
        select: {
            status: true,
            snapshot: { select: { status: true } },
            segments: {
                orderBy: { segmentOrder: 'asc' },
                select: {
                    id: true, airlineCode: true, flightNumber: true, origin: true, destination: true,
                    departureDate: true, scheduledDepartureUtc: true, scheduledArrivalUtc: true, monitorState: true,
                },
            },
        },
    })) as (Omit<CalendarTrip, 'segments'> & { segments: StoredSegment[] }) | null;
    if (!trip || (input.segmentId && !trip.segments.some((s) => s.id === input.segmentId))) return missing;

    const segments = await deps.localTimes(trip.segments);
    const locale = toAppLocale(input.locale);
    const events = flightEvents({ ...trip, segments }, findPassportAirport, locale, input.segmentId);
    if (!events.length) return { ok: false, status: 422, error: 'No confirmed flight times to add to a calendar yet' };

    const first = segments.find((s) => `${s.id}@flightagent.io` === events[0].uid)!;
    const label = events.length === 1
        ? `${first.airlineCode}${first.flightNumber}`
        : `trip-${events.length}-flights`;
    const filename = `flightagent-${label}-${first.departureDate.toISOString().slice(0, 10)}.ics`.replace(/[^A-Za-z0-9.-]/g, '');
    return { ok: true, body: buildCalendar(events, deps.now), filename };
}
