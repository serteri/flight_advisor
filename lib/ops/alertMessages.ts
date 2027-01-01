// lib/ops/alertMessages.ts
//
// The words of an ops alert: one email (subject, plain text, HTML) for the
// operator and one short SMS for the driver. Pure. Guest name and pickup note are
// operator-typed free text, so everything that goes into HTML is escaped.
// Times are UTC: the sender does not know the viewer's zone, and the driver link
// shows each person their own clock.

import { DATA_ATTRIBUTION_HTML, DATA_ATTRIBUTION_TEXT } from '@/lib/email/legalFooter';
import type { AlertKind } from '@/lib/ops/alertPolicy';
import { describeDelta, formatDuration, type OpsStatus } from '@/lib/ops/status';

export interface AlertFlight {
    flightNumber: string;
    flightDate: string;
    guestName: string | null;
    pickupNote: string | null;
    origin: string | null;
    destination: string | null;
    scheduledArrival: Date | null;
    estimatedArrival: Date | null;
    status: OpsStatus;
    terminal: string | null;
    gate: string | null;
    delayMinutes: number | null;
}

export interface AlertContent {
    subject: string;
    text: string;
    html: string;
    sms: string;
}

export const escapeHtml = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const utcTime = (d: Date | null): string | null => (d ? `${d.toISOString().slice(11, 16)} UTC` : null);

const HEADLINE: Record<AlertKind, (f: AlertFlight, delta: string | null) => string> = {
    DELAYED: (f) => (f.delayMinutes !== null && f.delayMinutes > 0 ? `delayed by ${formatDuration(f.delayMinutes)}` : 'delayed'),
    EARLY: (f) => (f.delayMinutes !== null && f.delayMinutes < 0 ? `arriving ${formatDuration(-f.delayMinutes)} early` : 'arriving early'),
    ON_TIME: () => 'back on schedule',
    CANCELLED: () => 'CANCELLED',
    DIVERTED: () => 'DIVERTED',
    LANDED: (f, delta) => `landed${delta && f.delayMinutes !== null && Math.abs(f.delayMinutes) >= 15 ? ` (${delta})` : ''}`,
};

export function buildAlert(kind: AlertKind, f: AlertFlight, shareUrl: string): AlertContent {
    const delta = describeDelta(f.delayMinutes);
    const headline = HEADLINE[kind](f, delta === 'On schedule' ? null : delta);
    const eta = utcTime(f.estimatedArrival ?? f.scheduledArrival);
    const sched = utcTime(f.scheduledArrival);
    const route = f.origin && f.destination ? `${f.origin} → ${f.destination}` : null;
    const place = [f.terminal ? `Terminal ${f.terminal}` : null, f.gate ? `Gate ${f.gate}` : null].filter(Boolean).join(', ') || null;
    const showEta = kind !== 'CANCELLED';

    const subject = `${f.flightNumber} ${headline}${showEta && eta ? ` · ETA ${eta}` : ''}${f.guestName ? ` · ${f.guestName}` : ''}`;

    const rows: Array<[string, string]> = [
        ['Flight', `${f.flightNumber}${route ? ` (${route})` : ''}`],
        ['Status', headline],
        ...(showEta && eta ? [['Expected arrival', eta] as [string, string]] : []),
        ...(showEta && sched && sched !== eta ? [['Scheduled', sched] as [string, string]] : []),
        ...(place ? [['Terminal / gate', place] as [string, string]] : []),
        ...(f.guestName ? [['Guest', f.guestName] as [string, string]] : []),
        ...(f.pickupNote ? [['Pickup note', f.pickupNote] as [string, string]] : []),
    ];

    const text = [`${f.flightNumber}: ${headline}`, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', `Driver link: ${shareUrl}`, DATA_ATTRIBUTION_TEXT].join('\n');

    const html = `<html><body style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
<h2 style="margin:0 0 12px;">${escapeHtml(f.flightNumber)}: ${escapeHtml(headline)}</h2>
<table style="border-collapse:collapse;">${rows
        .map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#64748b;">${escapeHtml(k)}</td><td style="padding:4px 0;font-weight:600;">${escapeHtml(v)}</td></tr>`)
        .join('')}</table>
<p style="margin-top:16px;"><a href="${escapeHtml(shareUrl)}">Open the driver link</a><br><span style="color:#64748b;font-size:13px;">Shows live times in the viewer's own time zone.</span></p>
${DATA_ATTRIBUTION_HTML}
</body></html>`;

    const smsParts = [
        `FlightAgent: ${f.flightNumber} ${headline}.`,
        showEta && eta ? `ETA ${eta}.` : null,
        place ? `${place}.` : null,
        f.guestName ? `Guest: ${f.guestName}.` : null,
        shareUrl,
    ].filter(Boolean);
    return { subject, text, html, sms: smsParts.join(' ') };
}
