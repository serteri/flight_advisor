// lib/reminders/server.ts
//
// Wires the reminder logic to the database, QStash and email.

import { Client } from '@upstash/qstash';
import { prisma } from '@/lib/prisma';
import { appUrl } from '@/lib/config/runtimeEnv';
import { deliverEmail } from '@/lib/email/deliver';
import { isQStashPublishAllowed } from '@/lib/guardian/qstashPolicy';
import { withLocalSchedules } from '@/lib/guardian/segmentSchedules';
import { loadUserLanguage } from '@/lib/i18n/userLanguage';
import { deliverReminder, UNCONFIRMED, type Send } from '@/lib/reminders/deliver';
import { reminderEmail } from '@/lib/reminders/email';
import type { ReminderKind } from '@/lib/reminders/plan';
import { syncTripReminders, type Publish, type ReminderDb } from '@/lib/reminders/sync';

const db = prisma as unknown as ReminderDb;

const publish: Publish = async (row) => {
    const token = process.env.QSTASH_TOKEN;
    if (!isQStashPublishAllowed() || !token) return null;
    const client = new Client({ token, baseUrl: process.env.QSTASH_URL });
    const seconds = Math.floor(row.runAt.getTime() / 1000);
    const response = await client.publishJSON({
        url: appUrl('/api/guardian/reminders'),
        body: { reminderId: row.id },
        notBefore: seconds,
        deduplicationId: `reminder-${row.id}-${seconds}`,
        retries: 3,
    });
    return 'messageId' in response ? response.messageId : null;
};

const send: Send = async (row) => {
    const segment = await prisma.flightSegment.findFirst({
        where: { id: row.segmentId, tripId: row.tripId },
        include: { trip: { select: { user: { select: { id: true, email: true } } } } },
    });
    if (!segment?.trip.user.email) return { success: false, error: 'No recipient' };
    // The same flight can be in two trips, or be removed and added again.
    const repeat = await prisma.tripReminder.findFirst({
        where: {
            id: { not: row.id }, kind: row.kind, flight: row.flight, departureUtc: row.departureUtc,
            trip: { userId: segment.trip.user.id },
            // Between two being sent at once, the lower id goes out.
            OR: [{ status: 'SENT' }, { status: 'SENDING', id: { lt: row.id } }, { status: 'FAILED', error: { startsWith: UNCONFIRMED } }],
        },
        select: { id: true },
    });
    if (repeat) return { success: false, duplicate: true };
    const [withLocal] = await withLocalSchedules([segment]);
    const locale = await loadUserLanguage(segment.trip.user.id);
    const message = reminderEmail(row.kind as ReminderKind, {
        flight: `${segment.airlineCode}${segment.flightNumber}`,
        origin: segment.origin,
        destination: segment.destination,
        departureUtc: row.departureUtc,
        departureLocal: withLocal.scheduledDepartureLocal,
        tripUrl: appUrl(`${locale === 'en' ? '' : `/${locale}`}/dashboard/guardian/${row.tripId}`),
    }, locale);
    return deliverEmail('reminder', { to: segment.trip.user.email, ...message }, { omitLegalFooter: true });
};

export const syncReminders = (tripId: string) => syncTripReminders(db, publish, tripId);
export const sendReminder = (id: string) => deliverReminder(db, publish, send, id);

/** Every trip that could need a reminder planned, moved or cancelled. */
export async function syncAllReminders(userId?: string): Promise<number> {
    // Prisma ignores an undefined filter, so an empty id must not mean "everyone".
    if (userId === '') return 0;
    const trips = await prisma.monitoredTrip.findMany({
        where: {
            ...(userId ? { userId } : {}),
            OR: [
                { status: 'ACTIVE', user: { reminderPreference: { isNot: null } } },
                { reminders: { some: { status: 'SCHEDULED' } } },
            ],
        },
        select: { id: true },
        take: 500,
    });
    for (const trip of trips) {
        await syncReminders(trip.id).catch((error) => console.error(`[Reminders] sync failed for ${trip.id}:`, error));
    }
    return trips.length;
}
