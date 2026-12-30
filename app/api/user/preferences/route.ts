import { NextRequest, NextResponse } from 'next/server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { DEFAULT_GUARDIAN_PREFERENCES } from '@/lib/guardian/notificationPolicy';
import { APP_LOCALES } from '@/lib/i18n/appLocale';
import { loadUserLanguage, saveUserLanguage } from '@/lib/i18n/userLanguage';

// Guardian alert preferences. Every field here is read by the Guardian notifier
// (services/notifications/guardianNotifier.ts); legacy price fields are not exposed
// or modified by this API.
const GUARDIAN_FIELDS = ['disruptionAlerts', 'scheduleChangeAlerts', 'gateAlerts', 'criticalAlerts'] as const;

const resolveSessionUserId = async () => {
  const session = await auth();
  if (!session?.user) return null;

  if (session.user.id) return session.user.id;
  if (!session.user.email) return null;

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true },
  });
  return user?.id || null;
};

const select = { disruptionAlerts: true, scheduleChangeAlerts: true, gateAlerts: true, criticalAlerts: true } as const;

export async function GET() {
  try {
    const userId = await resolveSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const prefs = await prisma.notificationPreference.findUnique({ where: { userId }, select });

    return NextResponse.json({ ...(prefs || DEFAULT_GUARDIAN_PREFERENCES), language: await loadUserLanguage(userId) }, { status: 200 });
  } catch (error) {
    console.error('[USER_PREFERENCES_GET] Failed:', error);
    return NextResponse.json({ error: 'Failed to load preferences' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await resolveSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const payload = await request.json().catch(() => null);
    if (!payload || typeof payload !== 'object') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    // Email language, saved on its own so it never touches the alert switches.
    const language = (payload as Record<string, unknown>).language;
    if (language !== undefined) {
      if (!(APP_LOCALES as readonly unknown[]).includes(language)) {
        return NextResponse.json({ error: 'Unsupported language' }, { status: 400 });
      }
      const onlyIfUnset = (payload as Record<string, unknown>).onlyIfUnset === true;
      const saved = await saveUserLanguage(userId, language as (typeof APP_LOCALES)[number], { onlyIfUnset });
      if (!saved && !onlyIfUnset) return NextResponse.json({ error: 'Failed to update preferences' }, { status: 500 });
      return NextResponse.json({ success: true }, { status: 200 });
    }

    // Only known boolean fields, and only the ones sent: a partial update never resets the others.
    const parsed: Partial<Record<(typeof GUARDIAN_FIELDS)[number], boolean>> = {};
    for (const field of GUARDIAN_FIELDS) {
      const value = (payload as Record<string, unknown>)[field];
      if (value === undefined) continue;
      if (typeof value !== 'boolean') {
        return NextResponse.json({ error: `${field} must be a boolean` }, { status: 400 });
      }
      parsed[field] = value;
    }
    if (Object.keys(parsed).length === 0) {
      return NextResponse.json({ error: 'No preference to update' }, { status: 400 });
    }

    const preferences = await prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...parsed },
      update: parsed,
      select,
    });

    return NextResponse.json({ success: true, preferences }, { status: 200 });
  } catch (error) {
    console.error('[USER_PREFERENCES_PATCH] Failed:', error);
    return NextResponse.json({ error: 'Failed to update preferences' }, { status: 500 });
  }
}
