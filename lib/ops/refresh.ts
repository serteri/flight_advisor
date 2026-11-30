// lib/ops/refresh.ts
//
// "Refresh now": the operator forces a check of one of their flights. Auth and
// ownership first (a flight that is not yours answers 404, same as a missing
// one), then a once-per-10-minutes-per-flight limit decided atomically in the
// database, then the same check a QStash checkpoint runs - so it also reuses a
// 15-minute-old snapshot of the same flight, respects the quota policy, and
// alerts only on a meaningful change.

import { MANUAL_REFRESH_GAP_MS, serializeOpsFlight, type OpsResponse, type OpsStore } from '@/lib/ops/api';
import { runOpsCheck, type CheckDeps } from '@/lib/ops/check';

export interface RefreshDeps {
    getUserId(): Promise<string | null>;
    store: Pick<OpsStore, 'claimManualRefresh'>;
    check: CheckDeps;
    now?: () => Date;
}

export async function handleRefresh(deps: RefreshDeps, id: string): Promise<OpsResponse> {
    const userId = await deps.getUserId();
    if (!userId) return { status: 401, body: { error: 'Unauthorized' } };

    const now = deps.now?.() ?? new Date();
    const claim = await deps.store.claimManualRefresh(id, userId, now, MANUAL_REFRESH_GAP_MS);
    if (claim.status === 'NOT_FOUND') return { status: 404, body: { error: 'Not found' } };
    if (claim.status === 'TOO_SOON') {
        const retryAfterSeconds = Math.max(1, Math.ceil((claim.availableAt.getTime() - now.getTime()) / 1000));
        return {
            status: 429,
            body: { error: 'This flight was refreshed a moment ago. Try again in a few minutes.', code: 'REFRESH_TOO_SOON', retryAfterSeconds, refreshAvailableAt: claim.availableAt.toISOString() },
            headers: { 'Retry-After': String(retryAfterSeconds) },
        };
    }

    const outcome = await runOpsCheck(deps.check, id, { manual: true });
    const flight = await deps.check.store.findForCheck(id);
    if (!flight || flight.userId !== userId) return { status: 404, body: { error: 'Not found' } };
    return { status: 200, body: { flight: serializeOpsFlight(flight), outcome } };
}
