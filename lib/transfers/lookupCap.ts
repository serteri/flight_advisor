// lib/transfers/lookupCap.ts
//
// The provider quota is shared with consumer trip monitoring, and anyone can
// open an account. So adding guest flights is capped twice: per account per UTC
// day, and for the whole module per UTC month. The global quota policy
// (lib/flightData/quotaPolicy.ts) still applies on top.

import type { CapStore } from '@/lib/flightData/anonLookupCap';

export const DEFAULT_OPS_USER_DAILY_CAP = 20;
// With the default quota (300 calls a month) the module gets at most half.
export const DEFAULT_OPS_MONTHLY_CAP = 150;

const cap = (raw: string | undefined, fallback: number): number => {
    const value = Number(raw);
    return raw?.trim() && Number.isInteger(value) && value >= 0 ? value : fallback;
};

export const DEFAULT_OPS_USER_DAILY_REFRESH_CAP = 40;

export type OpsCapDecision = 'OK' | 'USER_DAILY_LIMIT' | 'MODULE_MONTHLY_LIMIT';

export async function reserveOpsLookup(
    store: CapStore,
    userId: string,
    now = new Date(),
    env: Record<string, string | undefined> = process.env,
): Promise<OpsCapDecision> {
    const day = now.toISOString().slice(0, 10);
    // User first: a refused user must not spend the module's month.
    const userCap = cap(env.OPS_LOOKUP_DAILY_CAP, DEFAULT_OPS_USER_DAILY_CAP);
    if (!(await store.takeSlot(`OPS_LOOKUP_DAY:${userId}`, day, userCap))) return 'USER_DAILY_LIMIT';
    const monthCap = cap(env.OPS_LOOKUP_MONTHLY_CAP, DEFAULT_OPS_MONTHLY_CAP);
    if (!(await store.takeSlot('OPS_LOOKUP_MONTH', day.slice(0, 7), monthCap))) return 'MODULE_MONTHLY_LIMIT';
    return 'OK';
}

/** Automatic rechecks: capped per account per day, and counted in the same module month. */
export async function reserveOpsRefresh(
    store: CapStore,
    userId: string,
    now = new Date(),
    env: Record<string, string | undefined> = process.env,
): Promise<OpsCapDecision> {
    const day = now.toISOString().slice(0, 10);
    const userCap = cap(env.OPS_REFRESH_DAILY_CAP, DEFAULT_OPS_USER_DAILY_REFRESH_CAP);
    if (!(await store.takeSlot(`OPS_REFRESH_DAY:${userId}`, day, userCap))) return 'USER_DAILY_LIMIT';
    const monthCap = cap(env.OPS_LOOKUP_MONTHLY_CAP, DEFAULT_OPS_MONTHLY_CAP);
    if (!(await store.takeSlot('OPS_LOOKUP_MONTH', day.slice(0, 7), monthCap))) return 'MODULE_MONTHLY_LIMIT';
    return 'OK';
}
