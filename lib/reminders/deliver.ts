// lib/reminders/deliver.ts
//
// Sends one due reminder, at most once. The trip is re-synced first, so a
// reminder that has become irrelevant is cancelled instead of sent. When the
// email provider may have accepted a message (timeout, 5xx), it is not retried:
// a missed reminder is better than a repeated one.

import { syncTripReminders, type Publish, type ReminderDb, type ReminderRow } from '@/lib/reminders/sync';

export const MAX_ATTEMPTS = 3;
export const UNCONFIRMED = 'unconfirmed';
const EARLY_TOLERANCE_MS = 5 * 60 * 1000;

/** `duplicate`: the same reminder already went out for this account. */
export type Send = (row: ReminderRow) => Promise<{ success: boolean; duplicate?: boolean; unconfirmed?: boolean; error?: string }>;

export async function deliverReminder(
    db: ReminderDb,
    publish: Publish,
    send: Send,
    id: string,
    now: Date = new Date(),
): Promise<'sent' | 'ignored' | 'duplicate' | 'unconfirmed' | 'retry' | 'failed'> {
    if (!id) return 'ignored';
    const before = await db.tripReminder.findUnique({ where: { id } });
    if (!before || before.status !== 'SCHEDULED') return 'ignored';
    await syncTripReminders(db, publish, before.tripId, now);

    const row = await db.tripReminder.findUnique({ where: { id } });
    if (!row || row.status !== 'SCHEDULED' || row.runAt.getTime() > now.getTime() + EARLY_TOLERANCE_MS) return 'ignored';
    // Only one caller can move it out of SCHEDULED.
    const claim = await db.tripReminder.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'SENDING' } });
    if (!claim.count) return 'ignored';

    // `send` reports provider trouble as a result; anything it throws happened before the send.
    const result: Awaited<ReturnType<Send>> = await send(row).catch((error) => ({ success: false, error: error instanceof Error ? error.message : 'send failed' }));
    if (!result.success && result.unconfirmed) {
        await db.tripReminder.updateMany({ where: { id }, data: { status: 'FAILED', attempts: row.attempts + 1, error: `${UNCONFIRMED}: ${result.error ?? ''}`.slice(0, 500) } });
        return 'unconfirmed';
    }
    if (result.duplicate) {
        await db.tripReminder.updateMany({ where: { id }, data: { status: 'SKIPPED', error: 'duplicate' } });
        return 'duplicate';
    }
    if (result.success) {
        await db.tripReminder.updateMany({ where: { id }, data: { status: 'SENT', sentAt: now, error: null } });
        return 'sent';
    }
    const attempts = row.attempts + 1;
    const status = attempts >= MAX_ATTEMPTS ? 'FAILED' : 'SCHEDULED';
    await db.tripReminder.updateMany({ where: { id }, data: { status, attempts, error: (result.error ?? 'send failed').slice(0, 500) } });
    return status === 'FAILED' ? 'failed' : 'retry';
}
