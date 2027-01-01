// lib/reminders/email.ts
//
// The reminder message. Times are airport-local when stored, otherwise UTC and
// labelled as such.

import { intlLocaleFor, type AppLocale } from '@/lib/i18n/appLocale';
import type { ReminderKind } from '@/lib/reminders/plan';

export interface ReminderFacts {
    flight: string;
    origin: string;
    destination: string;
    departureUtc: Date;
    departureLocal: string | null; // YYYY-MM-DDTHH:mm at the origin airport
    tripUrl: string;
}

const COPY = {
    en: {
        subject: { TRIP: (f: string) => `Your trip is coming up: ${f}`, CHECK_IN: (f: string) => `Check in for ${f}`, AIRPORT: (f: string) => `Time to think about the airport: ${f}` },
        lead: {
            TRIP: 'Your trip is coming up. Check your passport, visa and baggage allowance.',
            CHECK_IN: 'Check-in may be open now. Opening times differ between airlines, so confirm with yours. If you have already checked in, ignore this.',
            AIRPORT: 'Plan your journey to the airport, and allow time for security and bag drop.',
        },
        departs: 'Scheduled departure', local: 'local time', utc: 'UTC (local time not available)',
        note: 'Based on the scheduled time we have stored. Confirm it with your airline.', manage: 'View the trip or change your reminders',
    },
    tr: {
        subject: { TRIP: (f: string) => `Seyahatiniz yaklaşıyor: ${f}`, CHECK_IN: (f: string) => `${f} için check-in`, AIRPORT: (f: string) => `Havalimanı hazırlığı: ${f}` },
        lead: {
            TRIP: 'Seyahatiniz yaklaşıyor. Pasaport, vize ve bagaj hakkınızı kontrol edin.',
            CHECK_IN: 'Check-in açılmış olabilir. Açılış saati havayoluna göre değişir; havayolunuzdan teyit edin. Check-in yaptıysanız bu iletiyi dikkate almayın.',
            AIRPORT: 'Havalimanına ulaşımınızı planlayın; güvenlik ve bagaj teslimi için zaman ayırın.',
        },
        departs: 'Tarifeli kalkış', local: 'yerel saat', utc: 'UTC (yerel saat bilinmiyor)',
        note: 'Kayıtlı tarifeli saate göre. Havayolunuzdan teyit edin.', manage: 'Seyahati görüntüle veya hatırlatıcıları değiştir',
    },
    de: {
        subject: { TRIP: (f: string) => `Ihre Reise steht bevor: ${f}`, CHECK_IN: (f: string) => `Check-in für ${f}`, AIRPORT: (f: string) => `An die Anreise zum Flughafen denken: ${f}` },
        lead: {
            TRIP: 'Ihre Reise steht bevor. Prüfen Sie Reisepass, Visum und Freigepäck.',
            CHECK_IN: 'Der Check-in ist möglicherweise geöffnet. Die Zeiten sind je nach Airline verschieden, bitte dort prüfen. Falls Sie schon eingecheckt sind, ignorieren Sie diese Nachricht.',
            AIRPORT: 'Planen Sie die Anreise zum Flughafen und Zeit für Sicherheitskontrolle und Gepäckabgabe ein.',
        },
        departs: 'Planmäßiger Abflug', local: 'Ortszeit', utc: 'UTC (Ortszeit nicht verfügbar)',
        note: 'Nach der gespeicherten Planzeit. Bitte bei Ihrer Airline prüfen.', manage: 'Reise ansehen oder Erinnerungen ändern',
    },
} as const;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function departureText(facts: Pick<ReminderFacts, 'departureUtc' | 'departureLocal'>, locale: AppLocale): string {
    const c = COPY[locale];
    // The stored local value is already a wall clock: format it as if it were UTC.
    const at = facts.departureLocal ? new Date(`${facts.departureLocal}:00Z`) : facts.departureUtc;
    const text = new Intl.DateTimeFormat(intlLocaleFor(locale), {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
    }).format(at);
    return `${text} ${facts.departureLocal ? c.local : c.utc}`;
}

export function reminderEmail(kind: ReminderKind, facts: ReminderFacts, locale: AppLocale) {
    const c = COPY[locale];
    const route = [facts.origin, facts.destination].filter((code) => code && code !== 'UNK').join(' → ');
    const lines = [c.lead[kind], `${facts.flight}${route ? ` · ${route}` : ''}`, `${c.departs}: ${departureText(facts, locale)}`, c.note];
    return {
        subject: c.subject[kind](facts.flight),
        text: [...lines, `${c.manage}: ${facts.tripUrl}`].join('\n\n'),
        html: [...lines.map((line) => `<p>${escapeHtml(line)}</p>`), `<p><a href="${escapeHtml(facts.tripUrl)}">${escapeHtml(c.manage)}</a></p>`].join(''),
    };
}
