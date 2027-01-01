// Owner only: the trip's next departures and planned reminders. Also brings the
// reminders up to date, so a flight added a moment ago is covered.

import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/prisma';
import { withLocalSchedules } from '@/lib/guardian/segmentSchedules';
import { syncReminders } from '@/lib/reminders/server';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await context.params;
    try {
        const trip = await prisma.monitoredTrip.findFirst({
            where: { id, userId },
            select: { segments: { orderBy: { segmentOrder: 'asc' } } },
        });
        if (!trip) return NextResponse.json({ error: 'Not found' }, { status: 404 });
        await syncReminders(id);
        const segments = await withLocalSchedules(trip.segments);
        const reminders = await prisma.tripReminder.findMany({
            where: { tripId: id, status: { in: ['SCHEDULED', 'SENT'] } },
            orderBy: { runAt: 'asc' },
            select: { segmentId: true, kind: true, runAt: true, status: true },
        });
        const flight = new Map(segments.map((s) => [s.id, `${s.airlineCode}${s.flightNumber}`]));
        return NextResponse.json({
            departures: segments
                .filter((s) => s.scheduledDepartureUtc)
                .map((s) => ({ flight: flight.get(s.id), origin: s.origin, utc: s.scheduledDepartureUtc, local: s.scheduledDepartureLocal })),
            reminders: reminders.map(({ segmentId, ...r }) => ({ ...r, flight: flight.get(segmentId) ?? '' })),
        }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
        console.error('[Reminders] could not load trip reminders:', error);
        return NextResponse.json({ error: 'Reminders are not available right now' }, { status: 500 });
    }
}
