// lib/reminders/access.ts
//
// Reminder emails start with internal testers, so real delivery can be proven on
// production before anyone else sees them. REMINDERS_PUBLIC=true opens them.

import { isMonitoringOpenTo } from '@/lib/flightData/monitoringAccess';

type Env = Record<string, string | undefined>;

export function areRemindersOpenTo(email: string | null | undefined, env: Env = process.env): boolean {
    if (env.REMINDERS_PUBLIC === 'true') return true;
    return isMonitoringOpenTo(email, { ...env, FLIGHT_MONITORING_PUBLIC: undefined });
}
