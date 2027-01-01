// The signed-in user's reminder settings. They apply to all of their trips.

import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/prisma';
import { areRemindersOpenTo } from '@/lib/reminders/access';
import { parsePrefs, REMINDERS_OFF } from '@/lib/reminders/plan';
import { syncAllReminders } from '@/lib/reminders/server';

async function allowed(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
    return areRemindersOpenTo(user?.email);
}
const closed = () => NextResponse.json({ error: 'Reminders are not available yet' }, { status: 403 });

const select = { tripDaysBefore: true, checkInHoursBefore: true, airportHoursBefore: true } as const;

export async function GET() {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    try {
        if (!(await allowed(userId))) return closed();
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
        if (!(await allowed(userId))) return closed();
        await prisma.reminderPreference.upsert({ where: { userId }, create: { userId, ...prefs }, update: prefs });
        await syncAllReminders(userId);
        return NextResponse.json(prefs);
    } catch (error) {
        console.error('[Reminders] could not save settings:', error);
        return NextResponse.json({ error: 'Reminders are not available right now' }, { status: 500 });
    }
}
