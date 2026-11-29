// lib/flightData/anonLookupCap.ts
//
// Global ceiling on provider calls made for visitors who are not signed in. The
// per-IP limit cannot stop several addresses (or one patient one) from using up
// the quota that trip monitoring shares. Counted in ApiQuotaState under its own
// provider keys: one row per UTC day and one per UTC month.

// The monthly cap is the one that protects the quota: with the default quota
// (300 calls a month) anonymous lookups get at most 20 %.
export const DEFAULT_ANON_LOOKUP_DAILY_LIMIT = 30;
export const DEFAULT_ANON_LOOKUP_MONTHLY_CAP = 60;

// 0 switches anonymous provider lookups off; anything unreadable means the default.
const cap = (raw: string | undefined, fallback: number): number => {
    const value = Number(raw);
    return raw?.trim() && Number.isInteger(value) && value >= 0 ? value : fallback;
};

export interface CapStore {
    /** Atomically counts one call if the row is still below the limit. */
    takeSlot(provider: string, period: string, limit: number): Promise<boolean>;
}

export async function reserveAnonymousLookup(
    store: CapStore,
    now = new Date(),
    env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
    const day = now.toISOString().slice(0, 10);
    // Day first: a refused day must not spend the month.
    if (!(await store.takeSlot('ANON_LOOKUP_DAY', day, cap(env.ANON_LOOKUP_DAILY_LIMIT, DEFAULT_ANON_LOOKUP_DAILY_LIMIT)))) return false;
    return store.takeSlot('ANON_LOOKUP_MONTH', day.slice(0, 7), cap(env.ANON_LOOKUP_MONTHLY_CAP, DEFAULT_ANON_LOOKUP_MONTHLY_CAP));
}
