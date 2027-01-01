// lib/reminders/sync.ts
//
// Brings a trip's stored reminders in line with its flights and the owner's
// settings, and hands the ones due soon to QStash. Safe to run any number of
// times. Anything no longer wanted is cancelled here; a QStash message that
// still arrives for it does nothing.

import { ORPHAN_AFTER_MS, withinPublishHorizon } from '@/lib/guardian/publishWindow';
import { areRemindersOpenTo } from '@/lib/reminders/access';
import { planReminders, REMINDERS_OFF, type ReminderPrefs, type ReminderTrip } from '@/lib/reminders/plan';

/** A reminder whose time passed longer ago than this is not created. */
export const LATE_GRACE_MS = 60 * 60 * 1000;
/** One still unsent this long after its time is outdated and is dropped. */
export const MAX_LATE_MS = 3 * 60 * 60 * 1000;

export interface ReminderRow {
    id: string;
    tripId: string;
    segmentId: string;
    kind: string;
    flight: string;
    runAt: Date;
    departureUtc: Date;
    status: string;
    messageId: string | null;
    attempts: number;
}

export interface ReminderDb {
    monitoredTrip: { findUnique(args: object): Promise<unknown> };
    tripReminder: {
        findMany(args: object): Promise<ReminderRow[]>;
        findUnique(args: object): Promise<ReminderRow | null>;
        create(args: object): Promise<unknown>;
        updateMany(args: object): Promise<{ count: number }>;
    };
}

/** Returns a message id, or null where publishing is not allowed. */
export type Publish = (row: { id: string; runAt: Date }) => Promise<string | null>;

type Loaded = ReminderTrip & { user: { email: string | null; reminderPreference: ReminderPrefs | null } };

export async function syncTripReminders(db: ReminderDb, publish: Publish, tripId: string, now: Date = new Date()): Promise<void> {
    if (!tripId) return;
    const trip = (await db.monitoredTrip.findUnique({
        where: { id: tripId },
        select: {
            status: true,
            snapshot: { select: { status: true } },
            user: { select: { email: true, reminderPreference: { select: { tripDaysBefore: true, checkInHoursBefore: true, airportHoursBefore: true } } } },
            segments: {
                orderBy: { segmentOrder: 'asc' },
                select: {
                    id: true, airlineCode: true, flightNumber: true, origin: true, destination: true, departureDate: true,
                    scheduledDepartureUtc: true, scheduledArrivalUtc: true, monitorState: true,
                },
            },
        },
    })) as Loaded | null;
    if (!trip) return;

    const key = (r: { segmentId: string; kind: string }) => `${r.segmentId}|${r.kind}`;
    const prefs = areRemindersOpenTo(trip.user.email) ? trip.user.reminderPreference : null;
    const wanted = new Map(planReminders(trip, prefs ?? REMINDERS_OFF, now).map((r) => [key(r), r]));
    const existing = await db.tripReminder.findMany({ where: { tripId } });
    const recent = (runAt: Date) => runAt.getTime() > now.getTime() - LATE_GRACE_MS;

    for (const row of existing) {
        const next = wanted.get(key(row));
        wanted.delete(key(row));
        if (!next) {
            if (row.status === 'SCHEDULED') await db.tripReminder.updateMany({ where: { id: row.id, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
            continue;
        }
        const moved = row.runAt.getTime() !== next.runAt.getTime() || row.departureUtc.getTime() !== next.departureUtc.getTime();
        // Sent reminders are never sent again, even if the flight moves.
        const revive = row.status === 'CANCELLED' && recent(next.runAt);
        if (revive || (row.status === 'SCHEDULED' && moved)) {
            await db.tripReminder.updateMany({
                where: { id: row.id, status: row.status },
                data: { status: 'SCHEDULED', runAt: next.runAt, departureUtc: next.departureUtc, messageId: null, attempts: 0, error: null },
            });
        }
    }

    for (const next of wanted.values()) {
        if (!recent(next.runAt)) continue;
        await db.tripReminder.create({ data: { tripId, ...next } }).catch((error: { code?: string }) => {
            if (error?.code !== 'P2002') throw error; // another run created it first
        });
    }

    const pending = await db.tripReminder.findMany({ where: { tripId, status: 'SCHEDULED' } });
    for (const row of pending) {
        if (now.getTime() - row.runAt.getTime() > MAX_LATE_MS) {
            await db.tripReminder.updateMany({ where: { id: row.id, status: 'SCHEDULED' }, data: { status: 'SKIPPED', error: 'outdated' } });
            continue;
        }
        const lost = row.messageId !== null && now.getTime() - row.runAt.getTime() > ORPHAN_AFTER_MS;
        if ((row.messageId !== null && !lost) || !withinPublishHorizon(row.runAt, now)) continue;
        try {
            const messageId = await publish(row);
            if (messageId) await db.tripReminder.updateMany({ where: { id: row.id, status: 'SCHEDULED', runAt: row.runAt }, data: { messageId, error: null } });
        } catch (error) {
            // Left unpublished: the daily run tries again.
            const message = error instanceof Error ? error.message : 'publish failed';
            console.error(`[Reminders] Could not publish ${row.id}: ${message}`);
            await db.tripReminder.updateMany({ where: { id: row.id, status: 'SCHEDULED' }, data: { error: message.slice(0, 500) } });
        }
    }
}
