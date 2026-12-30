// lib/guardian/quotaGiveUp.ts
//
// The quota blocked a flight's checks and no retry is left. Say so: on the trip
// page, to the admin, and once by email to the traveller.

import { prisma } from '@/lib/prisma';
import { deliverEmail } from '@/lib/email/sender';
import { appUrl } from '@/lib/config/runtimeEnv';
import { escapeHtml } from '@/lib/guardian/notificationPolicy';
import { loadGuardianPreferences } from '@/services/notifications/guardianPreferences';

export async function handleQuotaGiveUp(
    trip: { id: string; userId: string; user: { email: string | null } | null },
    segment: { id: string; airlineCode: string; flightNumber: string },
): Promise<void> {
    const flight = `${segment.airlineCode}${segment.flightNumber}`;
    console.error(`[Guardian] ADMIN: flight-data quota stopped checks for trip ${trip.id} (${flight}); no retry left`);

    // The unique (eventId, channel) row makes this once per flight.
    const eventId = `${trip.id}:QUOTA:${segment.id}`;
    try {
        await prisma.notificationDelivery.create({ data: { eventId, tripId: trip.id, channel: 'EMAIL', status: 'processing' } });
    } catch {
        return;
    }
    const finish = (status: 'sent' | 'skipped' | 'failed', lastError: string | null = null) =>
        prisma.notificationDelivery.updateMany({ where: { eventId, channel: 'EMAIL' }, data: { status, lastError, sentAt: new Date() } });

    const message = `We could not check ${flight} because our flight-data limit was reached. Please check its status with the airline.`;
    await prisma.guardianAlert.create({
        data: { tripId: trip.id, segmentId: segment.id, type: 'STATUS_UNAVAILABLE', severity: 'MEDIUM', title: `${flight} could not be checked`, message, isRead: false },
    });

    const to = trip.user?.email;
    const preferences = await loadGuardianPreferences(trip.userId);
    if (!to || !preferences.disruptionAlerts) {
        await finish('skipped', to ? 'User notification preference disabled' : 'No email address');
    } else {
        const url = appUrl(`/dashboard/guardian/${trip.id}`);
        const text = `${message}\n\nView trip details: ${url}`;
        const result = await deliverEmail('guardian-monitoring-gap', {
            to,
            subject: `We could not check ${flight}: please confirm it with the airline`,
            text,
            html: `<p>${escapeHtml(message)}</p><p><a href="${escapeHtml(url)}">View trip details</a></p>`,
        });
        await finish(result.success ? 'sent' : 'failed', result.success ? null : String(result.error ?? 'send failed'));
    }

    const admin = process.env.ADMIN_EMAIL?.trim();
    if (admin) {
        const text = `Quota stopped monitoring of ${flight} on trip ${trip.id}.`;
        await deliverEmail('quota-alert', { to: admin, subject: '[FlightAgent] A monitored flight could not be checked', text, html: `<p>${escapeHtml(text)}</p>` });
    }
}
