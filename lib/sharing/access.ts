// lib/sharing/access.ts
//
// Sharing puts provider-derived flight information in front of people other than
// the account holder. AeroDataBox's terms do not clearly allow that on the free
// plan, so on live data it is limited to internal testers until the provider
// confirms. TRIP_SHARING_PUBLIC=true opens it; it is deliberately separate from
// the monitoring switch.

import { isMonitoringOpenTo } from '@/lib/flightData/monitoringAccess';

type Env = Record<string, string | undefined>;

export function isSharingOpenTo(email: string | null | undefined, env: Env = process.env): boolean {
    if (env.TRIP_SHARING_PUBLIC === 'true') return true;
    return isMonitoringOpenTo(email, { ...env, FLIGHT_MONITORING_PUBLIC: undefined });
}
