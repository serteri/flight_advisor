// POST   add a connecting or return flight { flightNumber, date, legKey }
// DELETE ?segmentId=…  remove one (not the first)
// Signed-in users, own trips only.

import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { callerMayStartMonitoring, monitoringClosedResponse } from '@/lib/flightData/monitoringAccessServer';
import { addTripLeg, removeTripLeg, type LegResult } from '@/lib/guardian/tripLegs';

type Context = { params: Promise<{ id: string }> };

const respond = (result: LegResult) =>
    result.ok ? NextResponse.json({ success: true }) : NextResponse.json({ error: result.error, code: result.code }, { status: result.status });

export async function POST(request: Request, context: Context) {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!(await callerMayStartMonitoring())) return monitoringClosedResponse();
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    try {
        return respond(await addTripLeg((await context.params).id, userId, body));
    } catch (error) {
        console.error('[TripLegs] add failed:', error);
        return NextResponse.json({ error: 'Could not add the flight', code: 'SAVE_FAILED' }, { status: 500 });
    }
}

export async function DELETE(request: Request, context: Context) {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const segmentId = new URL(request.url).searchParams.get('segmentId') ?? '';
    try {
        return respond(await removeTripLeg((await context.params).id, userId, segmentId));
    } catch (error) {
        console.error('[TripLegs] remove failed:', error);
        return NextResponse.json({ error: 'Could not remove the flight', code: 'SAVE_FAILED' }, { status: 500 });
    }
}
