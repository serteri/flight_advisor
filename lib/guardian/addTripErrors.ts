// lib/guardian/addTripErrors.ts
//
// "Add booked trip" modal: which response means which inline error, and the
// final user-facing copy. Pure, so the mapping is tested without a browser.
// A provider that is unavailable is NEVER reported as "flight not found".

import { MAX_DAYS_AHEAD } from '@/lib/flights/flightDateRule';
import type { FlightLegOption } from '@/lib/flightData/legs';

export type AddTripErrorCode =
    | 'INVALID_FLIGHT_FORMAT'
    | 'INVALID_DATE'
    | 'DATE_PAST'
    | 'DATE_TOO_FAR'
    | 'FLIGHT_NOT_FOUND'
    | 'MULTIPLE_LEGS'
    | 'INVALID_SEGMENT'
    | 'INVALID_PNR'
    | 'RATE_LIMITED'
    | 'PROVIDER_UNAVAILABLE'
    | 'NETWORK_ERROR'
    | 'SAVE_FAILED'
    | 'MONITORING_CLOSED';

export interface AddTripErrorCopy {
    title: string;
    message: string;
    note?: string;
}

export const ADD_TRIP_ERRORS: Record<AddTripErrorCode, AddTripErrorCopy> = {
    INVALID_FLIGHT_FORMAT: { title: 'Check the flight number', message: 'Enter a valid flight number, for example QF549.' },
    INVALID_DATE: { title: 'Check the flight date', message: 'Choose a valid upcoming flight date.' },
    DATE_PAST: { title: 'This flight date has passed', message: 'Choose today or a future date.' },
    DATE_TOO_FAR: {
        title: 'Flight date is too far ahead',
        message: 'FlightAgent can currently track flights only within the supported booking window.',
        note: `Choose a date within the next ${MAX_DAYS_AHEAD} days.`,
    },
    FLIGHT_NOT_FOUND: {
        title: "We couldn't find this flight",
        message: "We couldn't find this flight for the selected date. Check the flight number and date, then try again.",
        note: 'Airline schedules can also change or may not yet be available.',
    },
    MULTIPLE_LEGS: {
        title: 'Choose your flight',
        message: 'This flight number has more than one route on this date. Select the flight that matches your booking.',
    },
    INVALID_SEGMENT: {
        title: 'Flight selection changed',
        message: 'The selected flight is no longer available. Search again and choose your flight.',
    },
    INVALID_PNR: {
        title: 'Check the booking reference',
        message: 'A booking reference (PNR) has 5 to 8 letters and numbers. You can also leave it empty.',
    },
    RATE_LIMITED: {
        title: 'Too many searches',
        message: "You've made several flight searches recently. Please wait a little while and try again.",
    },
    PROVIDER_UNAVAILABLE: {
        title: "We can't verify this flight right now",
        message: 'Our flight-data provider is temporarily unavailable. Please try again shortly.',
    },
    NETWORK_ERROR: {
        title: 'Connection problem',
        message: "We couldn't reach FlightAgent. Check your connection and try again.",
    },
    SAVE_FAILED: {
        title: "We couldn't add this trip",
        message: "Your flight was found, but we couldn't start monitoring it. Please try again.",
    },
    MONITORING_CLOSED: {
        title: 'Flight monitoring is not open yet',
        message: 'Live monitoring is limited to internal testing for now. The connection, rescue and seat map tools work without it.',
    },
};

export const FREE_PLAN_LIMIT_NOTE = 'Your Free plan includes one monitored flight at a time.';

export const ADD_TRIP_SUCCESS = {
    title: 'Flight monitoring is active',
    message: "We'll monitor this flight for important disruptions and email you when something meaningful changes.",
    primary: 'View monitored flight',
    secondary: 'Back to Booked Trips',
} as const;

// Translations of the copy above; English stays the source.
const TRANSLATED = {
    tr: {
        errors: {
            INVALID_FLIGHT_FORMAT: { title: 'Uçuş numarasını kontrol edin', message: 'Geçerli bir uçuş numarası girin, örneğin QF549.' },
            INVALID_DATE: { title: 'Uçuş tarihini kontrol edin', message: 'Geçerli, ileri tarihli bir uçuş günü seçin.' },
            DATE_PAST: { title: 'Bu uçuş tarihi geçmiş', message: 'Bugünü veya ileri bir tarihi seçin.' },
            DATE_TOO_FAR: { title: 'Uçuş tarihi çok ileride', message: 'FlightAgent şu anda yalnızca desteklenen tarih aralığındaki uçuşları izleyebiliyor.', note: `Önümüzdeki ${MAX_DAYS_AHEAD} gün içinde bir tarih seçin.` },
            FLIGHT_NOT_FOUND: { title: 'Bu uçuşu bulamadık', message: 'Seçilen tarihte bu uçuşu bulamadık. Uçuş numarasını ve tarihi kontrol edip yeniden deneyin.', note: 'Havayolu tarifeleri değişebilir veya henüz yayımlanmamış olabilir.' },
            MULTIPLE_LEGS: { title: 'Uçuşunuzu seçin', message: 'Bu uçuş numarasının bu tarihte birden fazla güzergâhı var. Rezervasyonunuza uyan uçuşu seçin.' },
            INVALID_SEGMENT: { title: 'Uçuş seçimi değişti', message: 'Seçilen uçuş artık listede yok. Yeniden arayıp uçuşunuzu seçin.' },
            INVALID_PNR: { title: 'Rezervasyon kodunu kontrol edin', message: 'Rezervasyon kodu (PNR) 5-8 harf ve rakamdan oluşur. Boş da bırakabilirsiniz.' },
            RATE_LIMITED: { title: 'Çok fazla arama', message: 'Kısa sürede birkaç uçuş araması yaptınız. Biraz bekleyip yeniden deneyin.' },
            PROVIDER_UNAVAILABLE: { title: 'Bu uçuşu şu anda doğrulayamıyoruz', message: 'Uçuş verisi sağlayıcımız geçici olarak yanıt vermiyor. Kısa süre sonra yeniden deneyin.' },
            NETWORK_ERROR: { title: 'Bağlantı sorunu', message: "FlightAgent'a ulaşamadık. Bağlantınızı kontrol edip yeniden deneyin." },
            SAVE_FAILED: { title: 'Bu seyahati ekleyemedik', message: 'Uçuşunuz bulundu ancak izlemeyi başlatamadık. Lütfen yeniden deneyin.' },
            MONITORING_CLOSED: { title: 'Uçuş izleme henüz açık değil', message: 'Canlı izleme şimdilik yalnızca dahili testlere açık. Aktarma, kurtarma ve koltuk planı araçları izleme olmadan da çalışır.' },
        },
        limitNote: 'Ücretsiz plan aynı anda tek bir uçuşun izlenmesini kapsar.',
        success: { title: 'Uçuş izleme etkin', message: 'Bu uçuşu önemli aksaklıklar için izleyecek ve anlamlı bir değişiklik olduğunda size e-posta göndereceğiz.', primary: 'İzlenen uçuşu aç', secondary: 'Rezerve seyahatlere dön' },
    },
    de: {
        errors: {
            INVALID_FLIGHT_FORMAT: { title: 'Flugnummer prüfen', message: 'Geben Sie eine gültige Flugnummer ein, zum Beispiel QF549.' },
            INVALID_DATE: { title: 'Flugdatum prüfen', message: 'Wählen Sie ein gültiges, bevorstehendes Flugdatum.' },
            DATE_PAST: { title: 'Dieses Flugdatum liegt in der Vergangenheit', message: 'Wählen Sie heute oder ein späteres Datum.' },
            DATE_TOO_FAR: { title: 'Flugdatum liegt zu weit in der Zukunft', message: 'FlightAgent kann Flüge derzeit nur im unterstützten Zeitraum verfolgen.', note: `Wählen Sie ein Datum innerhalb der nächsten ${MAX_DAYS_AHEAD} Tage.` },
            FLIGHT_NOT_FOUND: { title: 'Flug nicht gefunden', message: 'Für das gewählte Datum haben wir diesen Flug nicht gefunden. Prüfen Sie Flugnummer und Datum und versuchen Sie es erneut.', note: 'Flugpläne können sich ändern oder noch nicht veröffentlicht sein.' },
            MULTIPLE_LEGS: { title: 'Flug auswählen', message: 'Diese Flugnummer hat an diesem Tag mehrere Strecken. Wählen Sie den Flug passend zu Ihrer Buchung.' },
            INVALID_SEGMENT: { title: 'Flugauswahl geändert', message: 'Der gewählte Flug ist nicht mehr verfügbar. Suchen Sie erneut und wählen Sie Ihren Flug.' },
            INVALID_PNR: { title: 'Buchungscode prüfen', message: 'Ein Buchungscode (PNR) hat 5 bis 8 Buchstaben und Ziffern. Sie können das Feld auch leer lassen.' },
            RATE_LIMITED: { title: 'Zu viele Suchanfragen', message: 'Sie haben kurz hintereinander mehrere Flüge gesucht. Bitte warten Sie einen Moment.' },
            PROVIDER_UNAVAILABLE: { title: 'Flug derzeit nicht prüfbar', message: 'Unser Flugdatenanbieter ist vorübergehend nicht erreichbar. Bitte versuchen Sie es gleich erneut.' },
            NETWORK_ERROR: { title: 'Verbindungsproblem', message: 'Wir konnten FlightAgent nicht erreichen. Prüfen Sie Ihre Verbindung.' },
            SAVE_FAILED: { title: 'Reise konnte nicht hinzugefügt werden', message: 'Ihr Flug wurde gefunden, aber die Überwachung konnte nicht gestartet werden. Bitte erneut versuchen.' },
            MONITORING_CLOSED: { title: 'Flugüberwachung noch nicht verfügbar', message: 'Die Live-Überwachung ist vorerst internen Tests vorbehalten. Die Tools für Umstiege, Notfälle und Sitzpläne funktionieren auch ohne sie.' },
        },
        limitNote: 'Ihr kostenloser Tarif umfasst jeweils einen überwachten Flug.',
        success: { title: 'Flugüberwachung aktiv', message: 'Wir überwachen diesen Flug auf wichtige Störungen und schreiben Ihnen bei wesentlichen Änderungen.', primary: 'Überwachten Flug ansehen', secondary: 'Zurück zu den Buchungen' },
    },
} satisfies Record<string, { errors: Record<AddTripErrorCode, AddTripErrorCopy>; limitNote: string; success: Record<keyof typeof ADD_TRIP_SUCCESS, string> }>;

export function addTripCopy(locale: string): { errors: Record<AddTripErrorCode, AddTripErrorCopy>; limitNote: string; success: Record<keyof typeof ADD_TRIP_SUCCESS, string> } {
    return locale === 'tr' || locale === 'de'
        ? TRANSLATED[locale]
        : { errors: ADD_TRIP_ERRORS, limitNote: FREE_PLAN_LIMIT_NOTE, success: ADD_TRIP_SUCCESS };
}

export type LookupOutcome =
    | { kind: 'FOUND'; options: FlightLegOption[] }
    | { kind: 'ERROR'; code: AddTripErrorCode };

const FIELD_CODES: Record<string, AddTripErrorCode> = {
    INVALID_FLIGHT: 'INVALID_FLIGHT_FORMAT',
    INVALID_DATE: 'INVALID_DATE',
    DATE_PAST: 'DATE_PAST',
    DATE_TOO_FAR: 'DATE_TOO_FAR',
};

const asRecord = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** Response of POST /api/flights/lookup (the single lookup source) → card list or inline error. */
export function classifyLookupResponse(httpStatus: number, data: unknown): LookupOutcome {
    const body = asRecord(data);
    if (body.code === 'MONITORING_CLOSED') return { kind: 'ERROR', code: 'MONITORING_CLOSED' };
    if (httpStatus === 429 || body.status === 'RATE_LIMITED') return { kind: 'ERROR', code: 'RATE_LIMITED' };
    if (httpStatus === 400) {
        return { kind: 'ERROR', code: FIELD_CODES[String(body.code)] ?? 'PROVIDER_UNAVAILABLE' };
    }
    if (httpStatus >= 200 && httpStatus < 300) {
        if (body.status === 'FOUND' && Array.isArray(body.options) && body.options.length > 0) {
            return { kind: 'FOUND', options: body.options as FlightLegOption[] };
        }
        if (body.status === 'NOT_FOUND') return { kind: 'ERROR', code: 'FLIGHT_NOT_FOUND' };
    }
    // SKIPPED (quota / provider), 5xx, malformed body: we could not verify, which is not "not found".
    return { kind: 'ERROR', code: 'PROVIDER_UNAVAILABLE' };
}

export type SaveOutcome =
    | { kind: 'OK'; tripId: string | null }
    | { kind: 'LIMIT'; feature: string; current?: number; limit?: number }
    | { kind: 'ERROR'; code: AddTripErrorCode };

/** Response of POST /api/trips/monitor. */
export function classifySaveResponse(httpStatus: number, data: unknown): SaveOutcome {
    const body = asRecord(data);
    if (httpStatus === 402) {
        return {
            kind: 'LIMIT',
            feature: typeof body.feature === 'string' ? body.feature : 'monitored_trip',
            current: typeof body.current === 'number' ? body.current : undefined,
            limit: typeof body.limit === 'number' ? body.limit : undefined,
        };
    }
    if (httpStatus >= 200 && httpStatus < 300) {
        return { kind: 'OK', tripId: typeof body.tripId === 'string' ? body.tripId : null };
    }
    if (body.code === 'MONITORING_CLOSED') return { kind: 'ERROR', code: 'MONITORING_CLOSED' };
    if (httpStatus === 400) {
        if (body.code === 'FLIGHT_NOT_FOUND') return { kind: 'ERROR', code: 'FLIGHT_NOT_FOUND' };
        if (body.code === 'INVALID_SEGMENT') return { kind: 'ERROR', code: 'INVALID_SEGMENT' };
        if (body.code === 'INVALID_PNR') return { kind: 'ERROR', code: 'INVALID_PNR' };
        const fieldCode = FIELD_CODES[String(body.code)];
        if (fieldCode) return { kind: 'ERROR', code: fieldCode };
    }
    return { kind: 'ERROR', code: 'SAVE_FAILED' };
}
