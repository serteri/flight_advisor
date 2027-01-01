// app/api/ops/flights/route.ts
//
// Ops module: guest flights of the signed-in operator. All logic and the auth /
// ownership rules live in lib/ops/api.ts.
//   GET  ?tz=Europe/Berlin → today's and tomorrow's flights, earliest arrival first
//   POST { flightNumber, flightDate, guestName?, driverName?, driverPhone?, pickupNote?, arrivalAirport? }

import { NextResponse } from 'next/server';
import { handleCreate, handleList, type OpsResponse } from '@/lib/ops/api';
import { opsDeps } from '@/lib/ops/deps';

import { callerMayStartMonitoring, monitoringClosedResponse } from '@/lib/flightData/monitoringAccessServer';

export const dynamic = 'force-dynamic';

const respond = (r: OpsResponse) => NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store', ...r.headers } });

export async function GET(req: Request) {
    return respond(await handleList(opsDeps, new URL(req.url).searchParams.get('tz')));
}

export async function POST(req: Request) {
    // Signed-out callers fall through to the 401 of handleCreate.
    if ((await opsDeps.getUserId()) && !(await callerMayStartMonitoring())) return monitoringClosedResponse();
    let body: unknown;
    try {
        body = await req.json();
    } catch {
        // Unauthenticated callers still get 401 first.
        return respond(await handleCreate(opsDeps, null));
    }
    return respond(await handleCreate(opsDeps, body));
}
