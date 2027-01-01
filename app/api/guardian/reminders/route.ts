// POST /api/guardian/reminders  { reminderId }  - a due travel reminder, from QStash.

import { NextResponse } from 'next/server';
import { isQStashAuthorized } from '@/lib/guardian/qstashAuth';
import { sendReminder } from '@/lib/reminders/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
    const rawBody = await request.text();
    if (!(await isQStashAuthorized(request, rawBody, 'Reminders'))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    let id = '';
    try {
        id = String(JSON.parse(rawBody)?.reminderId ?? '');
    } catch {
        return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
    }
    try {
        const outcome = await sendReminder(id);
        console.log(`[Reminders] ${id}: ${outcome}`);
        // A 5xx makes QStash try again.
        return NextResponse.json({ outcome }, { status: outcome === 'retry' ? 500 : 200 });
    } catch (error) {
        console.error('[Reminders] delivery failed:', error);
        return NextResponse.json({ error: 'Delivery failed' }, { status: 500 });
    }
}
