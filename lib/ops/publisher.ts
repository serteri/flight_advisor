// lib/ops/publisher.ts
//
// Hands one pending checkpoint to QStash. Same environment rules as the Guardian
// scheduler (lib/guardian/scheduler.ts): real publishing only from Vercel
// production (or QSTASH_FORCE_LIVE=true); elsewhere the checkpoint stays in
// OpsFlight.nextCheckAt only, so a copied database or a preview can never
// schedule real callbacks or spend flight-data quota.
//
// QStash cannot delay a message by more than ~7 days, so a checkpoint further out
// is stored only (nextCheckAt) and published by the daily /api/ops/flights/publish-due.
//
// Never throws: a failed publish is logged and recovered by that daily run (it
// also republishes checkpoints that are overdue).

import { Client } from '@upstash/qstash';
import { appUrl } from '@/lib/config/runtimeEnv';
import { isQStashPublishAllowed } from '@/lib/guardian/qstashPolicy';
import { withinPublishHorizon } from '@/lib/guardian/publishWindow';

export type PublishOutcome = 'PUBLISHED' | 'STORED_NOT_ALLOWED' | 'STORED_BEYOND_WINDOW' | 'FAILED';

export const checkUrl = (): string => appUrl('/api/ops/flights/check');

export const dedupId = (flightId: string, runAt: Date): string => `ops-${flightId}-${runAt.getTime()}`;

let cached: Client | null | undefined;
function client(): Client | null {
    if (!isQStashPublishAllowed()) return null;
    if (cached !== undefined) return cached;
    const token = process.env.QSTASH_TOKEN;
    cached = token ? new Client({ token, baseUrl: process.env.QSTASH_URL }) : null;
    return cached;
}

export async function publishOpsCheck(flightId: string, runAt: Date, now: Date = new Date()): Promise<PublishOutcome> {
    if (!isQStashPublishAllowed()) {
        console.log(`[OpsScheduler] MOCK (not Vercel production): check for ${flightId} at ${runAt.toISOString()} stored, not published`);
        return 'STORED_NOT_ALLOWED';
    }
    if (!withinPublishHorizon(runAt, now)) {
        console.log(`[OpsScheduler] check for ${flightId} at ${runAt.toISOString()} is beyond the QStash delay window - the daily publish-due run will publish it`);
        return 'STORED_BEYOND_WINDOW';
    }
    const qstash = client();
    if (!qstash) {
        console.error(`[OpsScheduler] QSTASH_TOKEN missing - check for ${flightId} could not be scheduled`);
        return 'FAILED';
    }
    try {
        await qstash.publishJSON({
            url: checkUrl(),
            body: { flightId, runAt: runAt.toISOString() },
            notBefore: Math.floor(runAt.getTime() / 1000),
            deduplicationId: dedupId(flightId, runAt),
            retries: 3,
        });
        return 'PUBLISHED';
    } catch (error) {
        console.error(`[OpsScheduler] publish failed for ${flightId}: ${error instanceof Error ? error.message : error}`);
        return 'FAILED';
    }
}

export const publishOpsCheckVoid = async (flightId: string, runAt: Date): Promise<void> => {
    await publishOpsCheck(flightId, runAt);
};
