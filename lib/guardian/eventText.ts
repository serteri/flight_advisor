// Stored AlertEvent rows carry English text written when they were recorded.
// For other languages the sentence is rebuilt from the stored facts; events
// without facts get the name of their type. Nothing is invented.

import { describeChange, type FlightIdentity } from '@/lib/guardian/disruptionContent';
import { factsFromAlertEvent } from '@/lib/guardian/notificationPolicy';
import { toAppLocale, type AppLocale } from '@/lib/i18n/appLocale';

export const EVENT_TYPE_KEYS = [
    'DELAY_DETECTED', 'CANCELLATION_DETECTED', 'SCHEDULE_CHANGE', 'GATE_CHANGE', 'TERMINAL_CHANGE',
    'CONNECTION_RISK', 'EQUIPMENT_CHANGE', 'PROVIDER_UNAVAILABLE', 'CHECK_DELAYED', 'MONITORING_RECOVERED',
    'MONITORING_STALE', 'STATUS_UNAVAILABLE', 'STATUS_UPDATE',
] as const;

const TYPE_NAMES: Record<Exclude<AppLocale, 'en'>, Record<(typeof EVENT_TYPE_KEYS)[number], string>> = {
    tr: {
        DELAY_DETECTED: 'Gecikme tespit edildi', CANCELLATION_DETECTED: 'Uçuş iptali tespit edildi', SCHEDULE_CHANGE: 'Tarife değişti',
        GATE_CHANGE: 'Kapı değişti', TERMINAL_CHANGE: 'Terminal değişti', CONNECTION_RISK: 'Aktarma riski', EQUIPMENT_CHANGE: 'Uçak tipi değişti',
        PROVIDER_UNAVAILABLE: 'Uçuş verisi alınamadı', CHECK_DELAYED: 'Planlı kontrol gecikti', MONITORING_RECOVERED: 'İzleme normale döndü',
        MONITORING_STALE: 'İzleme güncel değil', STATUS_UNAVAILABLE: 'Durum doğrulanamadı', STATUS_UPDATE: 'Durum güncellemesi',
    },
    de: {
        DELAY_DETECTED: 'Verspätung erkannt', CANCELLATION_DETECTED: 'Flugannullierung erkannt', SCHEDULE_CHANGE: 'Flugzeiten geändert',
        GATE_CHANGE: 'Gate geändert', TERMINAL_CHANGE: 'Terminal geändert', CONNECTION_RISK: 'Anschluss gefährdet', EQUIPMENT_CHANGE: 'Flugzeugtyp geändert',
        PROVIDER_UNAVAILABLE: 'Flugdaten nicht verfügbar', CHECK_DELAYED: 'Geplante Prüfung verzögert', MONITORING_RECOVERED: 'Überwachung wieder normal',
        MONITORING_STALE: 'Überwachung nicht aktuell', STATUS_UNAVAILABLE: 'Status nicht prüfbar', STATUS_UPDATE: 'Statusmeldung',
    },
};

export interface EventLike {
    eventType: string;
    title: string;
    message: string;
    payload?: unknown;
    detectedAt: Date | string;
}

export function eventTypeName(eventType: string, locale: string): string {
    const lang = toAppLocale(locale);
    if (lang === 'en') return eventType.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
    return (TYPE_NAMES[lang] as Record<string, string>)[eventType] ?? TYPE_NAMES[lang].STATUS_UPDATE;
}

export function eventText(event: EventLike, locale: string, flight: FlightIdentity): { title: string; message: string } {
    const lang = toAppLocale(locale);
    if (lang === 'en') return { title: event.title, message: event.message };
    const facts = factsFromAlertEvent({ eventType: event.eventType, payload: event.payload, detectedAt: event.detectedAt });
    if (!facts) return { title: eventTypeName(event.eventType, lang), message: '' };
    const described = describeChange(facts, flight, lang);
    return { title: described.headline, message: described.whatChanged };
}
