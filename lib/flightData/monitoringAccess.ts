// lib/flightData/monitoringAccess.ts
//
// Who may start live flight monitoring. The flight data comes from AeroDataBox's
// free plan, which does not allow commercial use (terms 5.3), so in production
// only internal testers may spend provider calls until a licence is confirmed.
// FLIGHT_MONITORING_PUBLIC=true opens it to everyone. Trips already being
// monitored are not affected: this is checked only where something new starts.

import { isLiveFlightData } from '@/lib/flightData/client';

type Env = Record<string, string | undefined>;

export const MONITORING_CLOSED_CODE = 'MONITORING_CLOSED';
export const MONITORING_CLOSED_MESSAGE = 'Flight monitoring is not open to the public yet.';

// Development and preview use mock data, so nothing needs protecting there.
export function isMonitoringPublic(env: Env = process.env): boolean {
    return env.FLIGHT_MONITORING_PUBLIC === 'true' || !isLiveFlightData(env);
}

// Internal testers: INTERNAL_MONITORING_EMAILS (comma separated) and ADMIN_EMAIL.
export function isMonitoringOpenTo(email: string | null | undefined, env: Env = process.env): boolean {
    if (isMonitoringPublic(env)) return true;
    const who = email?.trim().toLowerCase();
    if (!who) return false;
    return [env.INTERNAL_MONITORING_EMAILS, env.ADMIN_EMAIL]
        .flatMap((list) => (list ?? '').split(','))
        .some((entry) => entry.trim().toLowerCase() === who);
}
