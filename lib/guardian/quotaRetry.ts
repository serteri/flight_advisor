// lib/guardian/quotaRetry.ts
//
// What to do when the provider quota blocks a checkpoint, so the flight is not
// silently left unmonitored. Pure.

export const MAX_QUOTA_RETRIES = 3;
export const QUOTA_RETRY_DELAY_MS = 6 * 60 * 60 * 1000;
/** Marks check rows that were skipped for quota, so retries can be counted. */
export const QUOTA_RETRY_MARK = 'QUOTA_RETRY';

export type QuotaRetryAction =
    | { action: 'SKIP' }                    // another check will cover this flight
    | { action: 'RETRY'; runAt: Date }
    | { action: 'GIVE_UP' };                // the user and the admin must be told

export function decideQuotaRetry(input: {
    now: Date;
    monitoringEndsAt: Date | null;
    /** The whole monthly quota is used up (every later check would be blocked too). */
    exhausted: boolean;
    laterCheckPending: boolean;
    retriesSoFar: number;
}): QuotaRetryAction {
    if (!input.exhausted && input.laterCheckPending) return { action: 'SKIP' };
    const runAt = new Date(input.now.getTime() + QUOTA_RETRY_DELAY_MS);
    const inWindow = !input.monitoringEndsAt || runAt.getTime() < input.monitoringEndsAt.getTime();
    if (input.retriesSoFar < MAX_QUOTA_RETRIES && inWindow) return { action: 'RETRY', runAt };
    return { action: 'GIVE_UP' };
}
