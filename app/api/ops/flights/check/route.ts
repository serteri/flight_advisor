// app/api/ops/flights/check/route.ts
//
// QStash delivery target for one OpsFlight checkpoint.
// POST /api/ops/flights/check   body: { flightId, runAt }
//
// Signed like /api/guardian/check: the Upstash-Signature header is verified with
// the QStash signing keys (lib/guardian/qstashAuth.ts); unsigned requests are
// accepted only with NODE_ENV=development. Everything else is 401 before any
// database or provider access.
//
// 2xx for every business outcome (checked, stale, finished) so QStash does not
// retry and spend another provider call; 500 only for unexpected errors, where
// the retry is wanted (the claim is released first, see lib/ops/check.ts).

import { NextResponse } from 'next/server';
import { assertRequiredRuntimeEnv } from '@/lib/config/runtimeEnv';
import { isQStashAuthorized } from '@/lib/guardian/qstashAuth';
import { runOpsCheck } from '@/lib/ops/check';
import { checkDeps } from '@/lib/ops/checkDeps';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
    const rawBody = await request.text();
    if (!(await isQStashAuthorized(request, rawBody, 'OpsCheck'))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: { flightId?: unknown; runAt?: unknown } = {};
    try {
        body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const flightId = typeof body.flightId === 'string' && body.flightId.length > 0 && body.flightId.length <= 64 ? body.flightId : null;
    const runAt = typeof body.runAt === 'string' ? new Date(body.runAt) : null;
    if (!flightId || !runAt || Number.isNaN(runAt.getTime())) {
        return NextResponse.json({ error: 'flightId and runAt are required' }, { status: 400 });
    }

    try {
        assertRequiredRuntimeEnv('ops-check');
        const outcome = await runOpsCheck(checkDeps, flightId, { runAt });
        // 503 makes QStash retry: if the other run died, the retry takes over.
        return NextResponse.json({ flightId, outcome }, { status: outcome.result === 'BUSY' ? 503 : 200 });
    } catch (error) {
        console.error(`[OpsCheck] Unexpected failure for flight ${flightId}:`, error);
        return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
    }
}
