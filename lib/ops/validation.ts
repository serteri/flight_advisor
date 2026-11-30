// lib/ops/validation.ts
//
// Input rules for POST /api/ops/flights. Free-text fields are trimmed, stripped
// of control characters and length-capped; React escapes them on output.

import { parseFlightNumber } from '@/lib/flights/flightNumber';
import { MAX_DAYS_AHEAD, validateFlightDate } from '@/lib/flights/flightDateRule';

export interface OpsFlightInput {
    flightNumber: string;
    flightDate: string;
    arrivalAirport: string | null;
    guestName: string | null;
    driverName: string | null;
    driverPhone: string | null;
    pickupNote: string | null;
    alertEmail: string | null;
}

export type OpsValidation =
    | { ok: true; value: OpsFlightInput }
    | { ok: false; field: string; code: string; error: string };

export const LIMITS = { guestName: 80, driverName: 80, driverPhone: 30, pickupNote: 300 } as const;
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
const LINK_RE = /(?:[a-z][a-z0-9+.-]*:\/\/|\bwww\.)/i;
const PHONE_RE = /^\+?[\d\s().-]{5,29}$/;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function text(raw: unknown, max: number): string | null | 'TOO_LONG' | 'INVALID' {
    if (raw === undefined || raw === null || raw === '') return null;
    if (typeof raw !== 'string') return 'INVALID';
    const cleaned = raw.replace(CONTROL, '').trim();
    if (!cleaned) return null;
    return cleaned.length > max ? 'TOO_LONG' : cleaned;
}

export function validateOpsFlightInput(body: unknown, now: Date = new Date()): OpsValidation {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { ok: false, field: 'body', code: 'INVALID_BODY', error: 'Invalid request body' };
    }
    const b = body as Record<string, unknown>;

    const parsed = parseFlightNumber(typeof b.flightNumber === 'string' ? b.flightNumber : '');
    if (!parsed) return { ok: false, field: 'flightNumber', code: 'INVALID_FLIGHT', error: 'Invalid flight number format' };

    const date = typeof b.flightDate === 'string' ? b.flightDate.trim() : '';
    const dateCheck = validateFlightDate(date, now);
    if (!dateCheck.ok) {
        const messages = {
            INVALID_DATE: 'Invalid date',
            DATE_PAST: 'Flight date is in the past',
            DATE_TOO_FAR: `Flight date is more than ${MAX_DAYS_AHEAD} days ahead`,
        } as const;
        return { ok: false, field: 'flightDate', code: dateCheck.code, error: messages[dateCheck.code] };
    }

    let arrivalAirport: string | null = null;
    if (b.arrivalAirport !== undefined && b.arrivalAirport !== null && b.arrivalAirport !== '') {
        const iata = typeof b.arrivalAirport === 'string' ? b.arrivalAirport.trim().toUpperCase() : '';
        if (!/^[A-Z]{3}$/.test(iata)) return { ok: false, field: 'arrivalAirport', code: 'INVALID_AIRPORT', error: 'Arrival airport must be a 3-letter IATA code' };
        arrivalAirport = iata;
    }

    const fields = {} as Record<'guestName' | 'driverName' | 'driverPhone' | 'pickupNote', string | null>;
    for (const key of ['guestName', 'driverName', 'driverPhone', 'pickupNote'] as const) {
        const value = text(b[key], LIMITS[key]);
        if (value === 'TOO_LONG') return { ok: false, field: key, code: 'TOO_LONG', error: `Maximum ${LIMITS[key]} characters` };
        if (value === 'INVALID') return { ok: false, field: key, code: 'INVALID', error: 'Must be text' };
        // These two are repeated in alerts sent from our address and number.
        if (value && (key === 'guestName' || key === 'pickupNote') && LINK_RE.test(value)) {
            return { ok: false, field: key, code: 'NO_LINKS', error: 'Links are not allowed here' };
        }
        fields[key] = value;
    }
    if (fields.driverPhone && !PHONE_RE.test(fields.driverPhone)) {
        return { ok: false, field: 'driverPhone', code: 'INVALID_PHONE', error: 'Invalid phone number' };
    }

    let alertEmail: string | null = null;
    if (b.alertEmail !== undefined && b.alertEmail !== null && b.alertEmail !== '') {
        const email = typeof b.alertEmail === 'string' ? b.alertEmail.trim().toLowerCase() : '';
        if (email.length > 254 || !EMAIL_RE.test(email)) return { ok: false, field: 'alertEmail', code: 'INVALID_EMAIL', error: 'Invalid alert email address' };
        alertEmail = email;
    }

    return { ok: true, value: { flightNumber: parsed.full, flightDate: date, arrivalAirport, alertEmail, ...fields } };
}
