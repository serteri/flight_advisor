// app/api/ops/flights/[id]/refresh/route.ts - "Refresh now" for one of the signed-in operator's flights.
// Rules (auth, ownership, once per 10 minutes) live in lib/ops/refresh.ts.

import { NextResponse } from 'next/server';
import { checkDeps } from '@/lib/ops/checkDeps';
import { getOpsUserId } from '@/lib/ops/session';
import { handleRefresh } from '@/lib/ops/refresh';
import { prismaOpsStore } from '@/lib/ops/store';

import { callerMayStartMonitoring, monitoringClosedResponse } from '@/lib/flightData/monitoringAccessServer';

export const dynamic = 'force-dynamic';

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if ((await getOpsUserId()) && !(await callerMayStartMonitoring())) return monitoringClosedResponse();
    const r = await handleRefresh({ getUserId: getOpsUserId, store: prismaOpsStore, check: checkDeps }, id);
    return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store', ...r.headers } });
}
