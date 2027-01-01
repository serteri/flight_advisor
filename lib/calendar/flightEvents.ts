// lib/calendar/flightEvents.ts
//
// Turns a trip's stored flights into calendar events. Pure: no lookups, no
// provider calls. A flight without verified departure and arrival instants is
// left out rather than given a made-up time.

import type { CalendarEvent } from '@/lib/calendar/ics';
import { CALENDAR_TEXT } from '@/lib/calendar/text';
import type { AppLocale } from '@/lib/i18n/appLocale';

export interface CalendarSegment {
    id: string;
    airlineCode: string;
    flightNumber: string;
    origin: string;
    destination: string;
    scheduledDepartureUtc: Date | null;
    scheduledArrivalUtc: Date | null;
    scheduledDepartureLocal?: string | null;
    scheduledArrivalLocal?: string | null;
    monitorState?: unknown;
}

export interface CalendarTrip {
    status: string;
    snapshot: { status: string | null } | null;
    segments: readonly CalendarSegment[]; // in travel order
}

export type AirportName = (iata: string) => { name: string; city: string } | null;

const MAX_FLIGHT_MS = 24 * 60 * 60 * 1000;
const known = (code: string) => /^[A-Z]{3}$/.test(code) && code !== 'UNK';

export function canExport(segment: Pick<CalendarSegment, 'origin' | 'destination'> & {
    scheduledDepartureUtc?: Date | string | null;
    scheduledArrivalUtc?: Date | string | null;
}): boolean {
    if (!known(segment.origin) || !known(segment.destination)) return false;
    if (!segment.scheduledDepartureUtc || !segment.scheduledArrivalUtc) return false;
    const length = new Date(segment.scheduledArrivalUtc).getTime() - new Date(segment.scheduledDepartureUtc).getTime();
    return length > 0 && length <= MAX_FLIGHT_MS;
}

/** "2027-01-02T18:15" -> "18:15 (2027-01-02)" */
const localText = (local: string) => `${local.slice(11, 16)} (${local.slice(0, 10)})`;

export function flightEvents(trip: CalendarTrip, airports: AirportName, locale: AppLocale, segmentId?: string | null): CalendarEvent[] {
    // The provider says this flight does not exist.
    if (trip.status === 'FLIGHT_NOT_FOUND') return [];
    const text = CALENDAR_TEXT[locale];

    return trip.segments.flatMap((segment, index) => {
        if ((segmentId && segment.id !== segmentId) || !canExport(segment)) return [];
        // The first flight's observed state is the trip snapshot; later ones keep their own.
        const state = (index === 0 ? trip.snapshot : segment.monitorState) as { status?: unknown } | null | undefined;
        const cancelled = String(state?.status ?? '').toUpperCase().includes('CANCEL');
        const flight = `${segment.airlineCode}${segment.flightNumber}`;
        const from = airports(segment.origin);
        const place = (code: string) => airports(code)?.city || code;

        const description = [
            `${flight}: ${place(segment.origin)} (${segment.origin}) → ${place(segment.destination)} (${segment.destination})`,
            segment.scheduledDepartureLocal ? `${text.departs}: ${localText(segment.scheduledDepartureLocal)}, ${text.localTime} ${segment.origin}` : null,
            segment.scheduledArrivalLocal ? `${text.arrives}: ${localText(segment.scheduledArrivalLocal)}, ${text.localTime} ${segment.destination}` : null,
            text.scheduleNote,
            'Flight data: AeroDataBox https://aerodatabox.com/',
        ].filter(Boolean).join('\n');

        return [{
            uid: `${segment.id}@flightagent.io`,
            start: new Date(segment.scheduledDepartureUtc!),
            end: new Date(segment.scheduledArrivalUtc!),
            summary: `${cancelled ? `${text.cancelled}: ` : ''}${flight} ${segment.origin} → ${segment.destination}`,
            location: from?.name ? `${from.name} (${segment.origin})` : segment.origin,
            description,
            cancelled,
        }];
    });
}
