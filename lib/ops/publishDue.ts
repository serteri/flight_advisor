// lib/ops/publishDue.ts
//
// The daily catch-up behind /api/ops/flights/publish-due. Pure selection rules;
// the route wires them to the database and QStash.
//
// A pending checkpoint (OpsFlight.nextCheckAt) needs publishing when
//   - it has just come inside QStash's delay window (due within 6 days, but not
//     within 5: each checkpoint passes through this one-day slice exactly once), or
//   - it is overdue: its message was lost (QStash outage, retries exhausted) or
//     it was never published (token missing at the time). A late check is still
//     worth running while the flight is in progress; one overdue by more than
//     12 hours is dropped (nextCheckAt cleared) rather than run blindly.
// Publishing an already-published checkpoint twice is harmless: the check
// handler claims a checkpoint atomically, so the second delivery is STALE.

import { PUBLISH_HORIZON_MS } from '@/lib/guardian/publishWindow';

const DAY = 24 * 60 * 60 * 1000;
export const OVERDUE_GRACE_MS = 30 * 60 * 1000;
export const OVERDUE_DROP_AFTER_MS = 12 * 60 * 60 * 1000;

export interface PendingCheckpoint { id: string; nextCheckAt: Date }

export type DueAction = 'PUBLISH' | 'DROP';
export interface DueDecision { id: string; nextCheckAt: Date; action: DueAction; reason: 'ENTERED_WINDOW' | 'OVERDUE' | 'OVERDUE_TOO_OLD' }

/** SQL-side prefilter bounds for the same rule. */
export function dueWindow(now: Date): { overdueBefore: Date; windowFrom: Date; windowTo: Date } {
    return {
        overdueBefore: new Date(now.getTime() - OVERDUE_GRACE_MS),
        windowFrom: new Date(now.getTime() + PUBLISH_HORIZON_MS - DAY),
        windowTo: new Date(now.getTime() + PUBLISH_HORIZON_MS),
    };
}

export function classifyDue(now: Date, rows: PendingCheckpoint[]): DueDecision[] {
    const { overdueBefore, windowFrom, windowTo } = dueWindow(now);
    const out: DueDecision[] = [];
    for (const row of rows) {
        const at = row.nextCheckAt.getTime();
        if (at < overdueBefore.getTime()) {
            const tooOld = now.getTime() - at > OVERDUE_DROP_AFTER_MS;
            out.push({ ...row, action: tooOld ? 'DROP' : 'PUBLISH', reason: tooOld ? 'OVERDUE_TOO_OLD' : 'OVERDUE' });
        } else if (at > windowFrom.getTime() && at <= windowTo.getTime()) {
            out.push({ ...row, action: 'PUBLISH', reason: 'ENTERED_WINDOW' });
        }
    }
    return out;
}
