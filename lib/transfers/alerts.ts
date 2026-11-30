// lib/transfers/alerts.ts
//
// What is worth telling the operator about, and the email that says it.

import { formatDay, formatTime } from '@/lib/transfers/display';
import { SHIFT_THRESHOLD_MINUTES, signedDelayMinutes, type OpsStatus } from '@/lib/transfers/status';

export interface AlertState {
    status: OpsStatus | null;
    /** Arrival the operator was last told about (initially the one shown when added). */
    alertedArrival: Date;
    terminal: string | null;
}

export interface AlertNext {
    status: OpsStatus | null;
    arrival: Date;
    terminal: string | null;
    timeZone: string | null;
}

/** Sentences describing the change, or null when there is nothing to report. */
export function describeChange(before: AlertState, after: AlertNext): string | null {
    const time = (at: Date) => `${formatTime(at, after.timeZone)} (${formatDay(at, after.timeZone)})`;
    const changed = before.status !== after.status;

    if (after.status === 'CANCELLED') return changed ? 'Flight cancelled.' : null;
    if (after.status === 'DIVERTED') return changed ? 'Flight diverted. Check where it is landing.' : null;
    if (after.status === 'LANDED') return changed ? `Landed at ${time(after.arrival)}.` : null;

    const parts: string[] = [];
    if (before.status === 'CANCELLED') parts.push('Flight is no longer shown as cancelled.');
    const shift = signedDelayMinutes(before.alertedArrival, after.arrival) ?? 0;
    if (Math.abs(shift) >= SHIFT_THRESHOLD_MINUTES) {
        parts.push(`Arrival moved ${Math.abs(shift)} min ${shift > 0 ? 'later' : 'earlier'}, now ${time(after.arrival)}.`);
    }
    if (before.terminal && after.terminal && before.terminal !== after.terminal) {
        parts.push(`Terminal changed from ${before.terminal} to ${after.terminal}.`);
    }
    return parts.length ? parts.join(' ') : null;
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function buildAlertEmail(input: {
    to: string; flightNumber: string; guestName: string; message: string; boardUrl: string; driverUrl: string;
}) {
    const subject = `${input.flightNumber} · ${input.guestName}: ${input.message}`.replace(/\s+/g, ' ').slice(0, 180);
    const text = [
        `${input.flightNumber} for ${input.guestName}`,
        input.message,
        '',
        `Arrivals board: ${input.boardUrl}`,
        `Driver link: ${input.driverUrl}`,
    ].join('\n');
    const html = `<p><strong>${escapeHtml(input.flightNumber)} for ${escapeHtml(input.guestName)}</strong></p>`
        + `<p>${escapeHtml(input.message)}</p>`
        + `<p><a href="${escapeHtml(input.boardUrl)}">Arrivals board</a> · <a href="${escapeHtml(input.driverUrl)}">Driver link</a></p>`;
    return { to: input.to, subject, text, html };
}
