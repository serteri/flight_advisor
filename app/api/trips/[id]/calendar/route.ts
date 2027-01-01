// GET /api/trips/{id}/calendar[?segment={segmentId}&lang=en|tr|de]
// Downloads the signed-in user's own flights as an .ics file. No provider calls.

import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { exportCalendar } from '@/lib/calendar/exportCalendar';
import { prisma } from '@/lib/prisma';
import { withLocalSchedules } from '@/lib/guardian/segmentSchedules';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const query = new URL(request.url).searchParams;
    const result = await exportCalendar(
        { tripId: (await context.params).id, userId, segmentId: query.get('segment'), locale: query.get('lang') },
        { db: prisma, localTimes: withLocalSchedules },
    );
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

    return new Response(result.body, {
        headers: {
            'Content-Type': 'text/calendar; charset=utf-8',
            'Content-Disposition': `attachment; filename="${result.filename}"`,
            'Cache-Control': 'private, no-store',
        },
    });
}
