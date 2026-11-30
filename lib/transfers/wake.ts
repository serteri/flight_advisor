// lib/transfers/wake.ts
//
// The database is only woken when a flight needs a check: each check time gets
// its own delayed QStash delivery to /api/ops/refresh. A once-a-day sweep
// publishes the times that were still too far ahead (and recovers lost ones).

const MINUTE = 60_000;

/** Check times are grouped into slots, so nearby flights share one wake-up. */
export const WAKE_SLOT_MS = 5 * MINUTE;
/** Daily sweep plus a day of slack; well inside the QStash delay limit. */
export const WAKE_HORIZON_MS = 48 * 60 * MINUTE;

export type Publisher = (slot: Date) => Promise<void>;

/** Distinct slots at or just after the given times, within the horizon. */
export function wakeSlots(times: Date[], now: Date): Date[] {
    const slots = times
        .map((t) => Math.max(t.getTime(), now.getTime()))
        .filter((t) => t - now.getTime() <= WAKE_HORIZON_MS)
        // +1 s: a delivery must never arrive before the check is due.
        .map((t) => Math.ceil((t + 1000) / WAKE_SLOT_MS) * WAKE_SLOT_MS);
    return [...new Set(slots)].sort((a, b) => a - b).map((t) => new Date(t));
}

/** Never throws: a failed publish is logged and the daily sweep catches up. */
export async function publishWakes(publish: Publisher, times: Date[], now: Date): Promise<void> {
    for (const slot of wakeSlots(times, now)) {
        try {
            await publish(slot);
        } catch (error) {
            console.error(`[OpsRefresh] could not schedule the wake-up at ${slot.toISOString()}`, error);
        }
    }
}
