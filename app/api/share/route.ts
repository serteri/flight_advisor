// Public, read-only: the itinerary behind a share link. The token arrives in the
// request body, never in a URL, so it stays out of request logs and referrers.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAirlineName } from '@/lib/airline-names';
import { withLocalSchedules } from '@/lib/guardian/segmentSchedules';
import { findPassportAirport } from '@/lib/passport/load';
import { isSharingOpenTo } from '@/lib/sharing/access';
import { readSharedTrip, toSharedFlights, type ShareReadDb } from '@/lib/sharing/view';

export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export async function POST(request: Request) {
    const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
    try {
        const found = await readSharedTrip(prisma as unknown as ShareReadDb, body?.token, isSharingOpenTo);
        if (!found) return NextResponse.json({ error: 'Not found' }, { status: 404, headers: HEADERS });
        const segments = await withLocalSchedules(found.trip.segments);
        const flights = toSharedFlights({ ...found.trip, segments }, findPassportAirport, getAirlineName);
        return NextResponse.json({ expiresAt: found.expiresAt.toISOString(), flights }, { headers: HEADERS });
    } catch (error) {
        console.error('[TripShare] lookup failed:', error instanceof Error ? error.message.split('\n').pop() : error);
        return NextResponse.json({ error: 'Unavailable' }, { status: 500, headers: HEADERS });
    }
}
