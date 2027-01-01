// The signed-in user's reminder settings. They apply to all of their trips.

import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/prisma';
import { parsePrefs, REMINDERS_OFF } from '@/lib/reminders/plan';
import { syncAllReminders } from '@/lib/reminders/server';

const select = { tripDaysBefore: true, checkInHoursBefore: true, airportHoursBefore: true } as const;

export async function GET() {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        return NextResponse.json((await prisma.reminderPreference.findUnique({ where: { userId }, select })) ?? REMINDERS_OFF);
    } catch (error) {
        console.error('[Reminders] could not read settings:', error);
        return NextResponse.json({ error: 'Reminders are not available right now' }, { status: 500 });
    }
}

export async function PUT(request: Request) {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const prefs = parsePrefs(await request.json().catch(() => null));
    if (!prefs) return NextResponse.json({ error: 'Unknown reminder setting' }, { status: 400 });
    try {
        await prisma.reminderPreference.upsert({ where: { userId }, create: { userId, ...prefs }, update: prefs });
        await syncAllReminders(userId);
        return NextResponse.json(prefs);
    } catch (error) {
        console.error('[Reminders] could not save settings:', error);
        return NextResponse.json({ error: 'Reminders are not available right now' }, { status: 500 });
    }
}
