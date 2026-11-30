// POST /api/ops/refresh — target of the QStash schedule created by
// scripts/setup-ops-refresh-schedule.ts. Signed with the QStash keys.

import { isQStashAuthorized } from '@/lib/guardian/qstashAuth';
import { runRefresh } from '@/lib/transfers/refresh';
import { refreshDeps } from '@/lib/transfers/refreshServer';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
    const rawBody = await request.text();
    if (!(await isQStashAuthorized(request, rawBody, 'OpsRefresh'))) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    try {
        const summary = await runRefresh(refreshDeps);
        console.log('[OpsRefresh] run complete', summary);
        return Response.json(summary);
    } catch (error) {
        console.error('[OpsRefresh] run failed', error);
        return Response.json({ error: 'Refresh failed' }, { status: 500 });
    }
}
