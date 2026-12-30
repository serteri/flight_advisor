// The language a user's notification emails are written in
// (NotificationPreference.language, added by docs/sql/sprint3_language.sql).
// Every read and write tolerates the column not existing yet: emails then go out
// in English and nothing else is affected.

import { prisma } from '@/lib/prisma';
import { toAppLocale, type AppLocale } from '@/lib/i18n/appLocale';

export async function loadUserLanguage(userId: string): Promise<AppLocale> {
    try {
        const row = await prisma.notificationPreference.findUnique({ where: { userId }, select: { language: true } });
        return toAppLocale(row?.language);
    } catch (error) {
        console.error('[LANGUAGE] Could not read the language preference, using English:', error);
        return 'en';
    }
}

/** `onlyIfUnset` keeps a language the user chose; used when we only infer it from the page they were on. */
export async function saveUserLanguage(userId: string, language: AppLocale, options: { onlyIfUnset?: boolean } = {}): Promise<boolean> {
    try {
        if (options.onlyIfUnset) {
            const row = await prisma.notificationPreference.findUnique({ where: { userId }, select: { language: true } });
            if (row?.language) return false;
        }
        await prisma.notificationPreference.upsert({
            where: { userId },
            create: { userId, language },
            update: { language },
            select: { userId: true },
        });
        return true;
    } catch (error) {
        console.error('[LANGUAGE] Could not save the language preference:', error);
        return false;
    }
}
