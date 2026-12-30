// lib/guardian/scheduleHistory.ts
//
// "Original / Previous / Current" for the trip page, read from the structured
// evidence stored on SCHEDULE_CHANGE events. The latest event per leg wins.
// Pure; events without evidence are ignored (nothing is reconstructed or guessed).

import { factsFromEvent, type StoredAlertEvent } from '@/lib/guardian/notificationPolicy';
import { isNotifiable } from '@/lib/guardian/disruptionContent';

export interface ScheduleHistoryEntry {
    part: 'departure' | 'arrival';
    original: string | null;
    previous: string | null;          // null when it equals the original (only two states exist)
    current: string;
    totalShiftMinutes: number | null;
    detectedAt: Date;
}

const rec = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
const str = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

export function scheduleHistoryFromEvents(events: readonly StoredAlertEvent[] | null | undefined): ScheduleHistoryEntry[] {
    const latest = new Map<'departure' | 'arrival', ScheduleHistoryEntry>();
    const ordered = [...(events ?? [])]
        .filter((event) => event.eventType === 'SCHEDULE_CHANGE')
        .sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime());

    for (const event of ordered) {
        const evidence = rec(rec(rec(event.payload).current).evidence);
        for (const part of ['departure', 'arrival'] as const) {
            if (latest.has(part)) continue;
            const leg = rec(evidence[part]);
            const current = str(leg.currentLocal);
            if (!current) continue;
            const original = str(leg.originalLocal);
            const sameAsOriginal = leg.previousUtc !== undefined && leg.previousUtc === leg.originalUtc;
            latest.set(part, {
                part,
                original,
                previous: sameAsOriginal ? null : str(leg.previousLocal),
                current,
                totalShiftMinutes: typeof leg.originalShiftMinutes === 'number' ? leg.originalShiftMinutes : null,
                detectedAt: new Date(event.detectedAt),
            });
        }
    }
    return (['departure', 'arrival'] as const).flatMap((part) => latest.get(part) ?? []);
}

/**
 * Shift from the original schedule that the user was last told about, per leg, from stored
 * SCHEDULE_CHANGE events. History-only events (not notifiable) do not count as "told".
 */
export function lastToldShifts(events: readonly { detectedAt: Date | string; payload?: unknown }[]): { departure?: number; arrival?: number } {
    const told: { departure?: number; arrival?: number } = {};
    const ordered = [...events].sort((a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime());
    for (const event of ordered) {
        const current = rec(rec(event.payload).current);
        const facts = factsFromEvent({ type: 'SCHEDULE_CHANGE', current });
        if (!facts || !isNotifiable(facts)) continue;
        const part = current.part === 'arrival' ? 'arrival' : 'departure';
        if (told[part] === undefined && typeof current.originalShiftMinutes === 'number') told[part] = current.originalShiftMinutes;
    }
    return told;
}
