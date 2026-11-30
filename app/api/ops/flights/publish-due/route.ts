// app/api/ops/flights/publish-due/route.ts
//
// Daily QStash schedule target (scripts/setup-ops-publish-schedule.ts creates the
// schedule). Publishes the pending checkpoints that have entered QStash's 6-day
// delay window and recovers overdue ones. Signed with the QStash keys like
// /api/ops/flights/check. Idempotent: publishing a checkpoint twice is harmless.

import { NextResponse } from 'next/server';
import { assertRequiredRuntimeEnv } from '@/lib/config/runtimeEnv';
import { isQStashAuthorized } from '@/lib/guardian/qstashAuth';
import { isQStashPublishAllowed } from '@/lib/guardian/qstashPolicy';
import { classifyDue } from '@/lib/ops/publishDue';
import { publishOpsCheck } from '@/lib/ops/publisher';
import { prismaPublishDueStore } from '@/lib/ops/store';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
    const rawBody = await request.text();
    if (!(await isQStashAuthorized(request, rawBody, 'OpsPublishDue'))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!isQStashPublishAllowed()) return NextResponse.json({ skipped: 'QStash publishing is not allowed in this environment' });

    try {
        assertRequiredRuntimeEnv('ops-publish-due');
        const now = new Date();
        const decisions = classifyDue(now, await prismaPublishDueStore.findDueCandidates(now));
        const summary = { considered: decisions.length, published: 0, dropped: 0, failed: 0 };
        for (const d of decisions) {
            if (d.action === 'DROP') {
                await prismaPublishDueStore.drop(d.id, d.nextCheckAt);
                summary.dropped++;
                continue;
            }
            // Overdue rows keep their original runAt (the handler's claim key); QStash delivers a past notBefore at once.
            const outcome = await publishOpsCheck(d.id, d.nextCheckAt, now);
            if (outcome === 'PUBLISHED') summary.published++; else summary.failed++;
        }
        console.log('[OpsPublishDue] run complete', summary);
        return NextResponse.json(summary);
    } catch (error) {
        console.error('[OpsPublishDue] Unexpected failure:', error);
        return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
    }
}
