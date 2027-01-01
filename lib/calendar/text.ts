// lib/calendar/text.ts — wording inside the downloaded calendar events.

import type { AppLocale } from '@/lib/i18n/appLocale';

export const CALENDAR_TEXT: Record<AppLocale, { departs: string; arrives: string; localTime: string; cancelled: string; scheduleNote: string }> = {
    en: {
        departs: 'Scheduled departure', arrives: 'Scheduled arrival', localTime: 'local time at', cancelled: 'Cancelled',
        scheduleNote: 'Times are the schedule when this file was downloaded and do not update by themselves. Check with your airline.',
    },
    tr: {
        departs: 'Tarifeli kalkış', arrives: 'Tarifeli varış', localTime: 'yerel saat:', cancelled: 'İptal',
        scheduleNote: 'Saatler, dosyanın indirildiği andaki tarifedir ve kendiliğinden güncellenmez. Havayolunuzdan teyit edin.',
    },
    de: {
        departs: 'Geplanter Abflug', arrives: 'Geplante Ankunft', localTime: 'Ortszeit', cancelled: 'Gestrichen',
        scheduleNote: 'Die Zeiten entsprechen dem Flugplan beim Herunterladen und aktualisieren sich nicht selbst. Bitte bei der Airline prüfen.',
    },
};
