// lib/reminders/plan.ts
//
// Which reminders a trip should have. Pure: stored flight times only, no
// provider calls.

import { isConnection } from '@/lib/guardian/segments';

export const REMINDER_CHOICES = {
    tripDaysBefore: [0, 3, 7],
    checkInHoursBefore: [0, 24, 48],
    airportHoursBefore: [0, 2, 3, 4],
} as const;
export type ReminderPrefs = Record<keyof typeof REMINDER_CHOICES, number>;
export const REMINDERS_OFF: ReminderPrefs = { tripDaysBefore: 0, checkInHoursBefore: 0, airportHoursBefore: 0 };

/** null when any value is not one of the offered choices. */
export function parsePrefs(input: unknown): ReminderPrefs | null {
    const value = (input ?? {}) as Record<string, unknown>;
    const out = { ...REMINDERS_OFF };
    for (const key of Object.keys(REMINDER_CHOICES) as (keyof ReminderPrefs)[]) {
        if (!(REMINDER_CHOICES[key] as readonly unknown[]).includes(value[key])) return null;
        out[key] = value[key] as number;
    }
    return out;
}

export type ReminderKind = 'TRIP' | 'CHECK_IN' | 'AIRPORT';

export interface ReminderSegment {
    id: string;
    airlineCode: string;
    flightNumber: string;
    origin: string;
    destination: string;
    departureDate: Date;
    scheduledDepartureUtc: Date | null;
    scheduledArrivalUtc: Date | null;
    monitorState?: unknown;
}

export interface PlannedReminder {
    segmentId: string;
    kind: ReminderKind;
    flight: string;
    runAt: Date;
    departureUtc: Date;
}

export interface ReminderTrip {
    status: string;
    snapshot: { status?: string | null } | null;
    segments: ReminderSegment[]; // in travel order
}

const HOUR = 60 * 60 * 1000;
// Monitoring checks the flight exactly 24 and 3 hours before departure. Sending
// a little later lets a changed time or a cancellation be stored first.
export const AFTER_CHECK_MS = 10 * 60 * 1000;

/** The flight's last recorded status says it was cancelled. */
export function isCancelled(trip: ReminderTrip, index: number): boolean {
    const state = (index === 0 ? trip.snapshot : trip.segments[index].monitorState) as { status?: unknown } | null | undefined;
    return String(state?.status ?? '').toUpperCase().startsWith('CANCEL');
}

export function planReminders(trip: ReminderTrip, prefs: ReminderPrefs, now: Date): PlannedReminder[] {
    if (trip.status !== 'ACTIVE') return [];
    return trip.segments.flatMap((segment, index) => {
        const departureUtc = segment.scheduledDepartureUtc;
        // No confirmed time, already gone, or cancelled: nothing to remind about.
        if (!departureUtc || departureUtc <= now || isCancelled(trip, index)) return [];
        const previous = trip.segments[index - 1];
        const startsJourney = !previous || !isConnection(previous, segment);
        const wanted: [ReminderKind, number][] = [
            ['TRIP', startsJourney ? prefs.tripDaysBefore * 24 : 0],
            ['CHECK_IN', prefs.checkInHoursBefore],
            ['AIRPORT', startsJourney ? prefs.airportHoursBefore : 0],
        ];
        return wanted
            .filter(([, hours]) => hours > 0)
            .map(([kind, hours]) => ({
                segmentId: segment.id, kind, departureUtc,
                flight: `${segment.airlineCode}${segment.flightNumber}`,
                runAt: new Date(departureUtc.getTime() - hours * HOUR + AFTER_CHECK_MS),
            }));
    });
}
