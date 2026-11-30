// lib/ops/checkpoints.ts
//
// When a guest flight is re-checked. Pure.
//
// Checkpoints are offsets from the CURRENT best arrival estimate: T-4h, T-2h,
// T-1h, T-30m and T+15m. They are planned one at a time (the next one is
// scheduled when a check finishes), so a flight that slips by two hours moves
// its remaining checkpoints with it instead of checking early against a stale
// time. Checkpoints already in the past are skipped.
//
// A flight still in the air after T+15m (late, or not yet reported landed)
// gets a short tail: every 30 minutes until three hours past the estimate,
// then monitoring stops. LANDED and CANCELLED stop it at once.

import type { OpsStatus } from '@/lib/ops/status';

const MIN = 60 * 1000;

export const CHECKPOINT_OFFSETS_MS = [-240 * MIN, -120 * MIN, -60 * MIN, -30 * MIN, 15 * MIN] as const;
export const TAIL_INTERVAL_MS = 30 * MIN;
export const TAIL_WINDOW_MS = 3 * 60 * MIN;

/** Nothing left to monitor: the flight is down or will never fly. */
export const isFinishedStatus = (status: OpsStatus): boolean => status === 'LANDED' || status === 'CANCELLED';

export interface PlannableFlight {
    flightDate: string;
    status: OpsStatus;
    scheduledArrival: Date | null;
    estimatedArrival: Date | null;
}

/** Best arrival estimate; for a flight the provider has not published yet, noon UTC on its date. */
export function planningArrival(f: Pick<PlannableFlight, 'flightDate' | 'scheduledArrival' | 'estimatedArrival'>): Date {
    return f.estimatedArrival ?? f.scheduledArrival ?? new Date(`${f.flightDate}T12:00:00.000Z`);
}

/** The next time to check this flight after `now`, or null when monitoring is over. */
export function nextCheckpoint(now: Date, f: PlannableFlight): Date | null {
    if (isFinishedStatus(f.status)) return null;
    const arrival = planningArrival(f).getTime();

    for (const offset of CHECKPOINT_OFFSETS_MS) {
        const at = arrival + offset;
        if (at > now.getTime()) return new Date(at);
    }
    if (now.getTime() < arrival + TAIL_WINDOW_MS) return new Date(now.getTime() + TAIL_INTERVAL_MS);
    return null;
}
