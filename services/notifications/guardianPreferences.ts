// Server-side read of the user's Guardian alert preferences. Every path that sends a
// Guardian notification goes through this.

import { prisma } from '@/lib/prisma';
import { DEFAULT_GUARDIAN_PREFERENCES, type GuardianPreferences } from '@/lib/guardian/notificationPolicy';

// A missing row, or a read failure, means "everything on": a travel notification is
// never lost to a DB hiccup.
export async function loadGuardianPreferences(userId: string): Promise<GuardianPreferences> {
    try {
        const row = await prisma.notificationPreference.findUnique({
            where: { userId },
            select: { disruptionAlerts: true, scheduleChangeAlerts: true, gateAlerts: true, criticalAlerts: true },
        });
        return row ? { ...DEFAULT_GUARDIAN_PREFERENCES, ...row } : DEFAULT_GUARDIAN_PREFERENCES;
    } catch (error) {
        console.error('[NOTIFIER] Could not read notification preferences, defaulting to enabled:', error);
        return DEFAULT_GUARDIAN_PREFERENCES;
    }
}
