// lib/calendar/ics.ts
//
// A minimal iCalendar (RFC 5545) writer for one-off downloads. Pure.
// Instants are written in UTC, so Apple Calendar, Google Calendar and Outlook
// each show them correctly in the viewer's own time zone without VTIMEZONE data.

export interface CalendarEvent {
    uid: string;
    start: Date;
    end: Date;
    summary: string;
    location: string | null;
    description: string;
    cancelled: boolean;
}

const stamp = (date: Date) => `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;

const escapeText = (value: string) => value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
    // Other control characters are not allowed in a text value.
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');

/** Lines are at most 75 octets; a longer one continues on the next line after a space. */
export function foldLine(line: string): string {
    const encoder = new TextEncoder();
    let out = '';
    let size = 0;
    for (const char of line) {
        const bytes = encoder.encode(char).length;
        if (size + bytes > 75) {
            out += '\r\n ';
            size = 1;
        }
        out += char;
        size += bytes;
    }
    return out;
}

export function buildCalendar(events: readonly CalendarEvent[], now: Date = new Date()): string {
    // Rises with every download, so importing a newer file replaces the older event.
    const sequence = Math.floor(now.getTime() / 60000);
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//FlightAgent//Flight Calendar//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        ...events.flatMap((event) => [
            'BEGIN:VEVENT',
            `UID:${event.uid}`,
            `DTSTAMP:${stamp(now)}`,
            `SEQUENCE:${sequence}`,
            `DTSTART:${stamp(event.start)}`,
            `DTEND:${stamp(event.end)}`,
            `SUMMARY:${escapeText(event.summary)}`,
            ...(event.location ? [`LOCATION:${escapeText(event.location)}`] : []),
            `DESCRIPTION:${escapeText(event.description)}`,
            `STATUS:${event.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
            'END:VEVENT',
        ]),
        'END:VCALENDAR',
    ];
    return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
