// lib/transfers/schedule.ts
//
// When a tracked arrival is rechecked. Few, well-placed calls: the provider
// quota is small and shared with consumer monitoring.

import type { OpsStatus } from '@/lib/transfers/status';

const MINUTE = 60_000;

/** Minutes relative to the currently expected arrival. */
export const CHECKPOINT_OFFSETS_MIN = [-180, -90, -30, 20, 90] as const;
/** Hard cap of refresh calls per flight, however often the estimate moves. */
export const MAX_REFRESHES_PER_FLIGHT = 6;
export const GIVE_UP_AFTER_ARRIVAL_MIN = 6 * 60;

const FINAL: ReadonlyArray<OpsStatus> = ['LANDED', 'CANCELLED', 'DIVERTED'];

export function nextCheckAt(input: {
    expectedArrival: Date;
    status: OpsStatus | null;
    refreshCount: number;
    now: Date;
}): Date | null {
    const { expectedArrival, status, refreshCount, now } = input;
    if (status && FINAL.includes(status)) return null;
    if (refreshCount >= MAX_REFRESHES_PER_FLIGHT) return null;
    for (const offset of CHECKPOINT_OFFSETS_MIN) {
        const at = expectedArrival.getTime() + offset * MINUTE;
        if (at > now.getTime()) return new Date(at);
    }
    return null;
}

/** A failed or blocked check is retried later, until the arrival is long past. */
export function retryAt(expectedArrival: Date, now: Date, delayMinutes: number): Date | null {
    const at = now.getTime() + delayMinutes * MINUTE;
    return at > expectedArrival.getTime() + GIVE_UP_AFTER_ARRIVAL_MIN * MINUTE ? null : new Date(at);
}
