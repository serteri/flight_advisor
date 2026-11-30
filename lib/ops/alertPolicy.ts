// lib/ops/alertPolicy.ts
//
// When the operator is told, and when they are not. Pure.
//
// The baseline is what the operator was LAST told (or saw when they added the
// flight): lastAlertStatus / lastAlertDelayMinutes. A check alerts only when the
// flight differs from that baseline in a way that matters:
//   - it is now CANCELLED, DIVERTED or LANDED (and was not, as last told), or
//   - its delay moved 15+ minutes from the last-told delay (later, or earlier;
//     an early arrival of 15+ minutes counts because it is a move from 0).
// The same delay twice, or a wobble under 15 minutes, never alerts.

import { NOTABLE_MINUTES, type OpsStatus } from '@/lib/ops/status';

export type AlertKind = 'DELAYED' | 'EARLY' | 'ON_TIME' | 'CANCELLED' | 'DIVERTED' | 'LANDED';
export type AlertDecision = { alert: false } | { alert: true; kind: AlertKind };

export interface AlertBaseline { status: OpsStatus | null; delayMinutes: number | null }
export interface AlertCurrent { status: OpsStatus; delayMinutes: number | null }

const STATUS_ALERTS: readonly OpsStatus[] = ['CANCELLED', 'DIVERTED', 'LANDED'];

export function decideAlert(last: AlertBaseline, current: AlertCurrent): AlertDecision {
    if (STATUS_ALERTS.includes(current.status)) {
        return current.status !== last.status ? { alert: true, kind: current.status as AlertKind } : { alert: false };
    }
    // Once told it is cancelled or landed, later wobble is noise.
    if (last.status === 'CANCELLED' || last.status === 'LANDED') return { alert: false };
    if (current.status === 'UNKNOWN' || current.delayMinutes === null) return { alert: false };

    const move = current.delayMinutes - (last.delayMinutes ?? 0);
    if (Math.abs(move) < NOTABLE_MINUTES) return { alert: false };
    // Report the flight's state against its schedule, not the size of the step
    // (a delay that shrank to 5 minutes is "back on schedule", not "delayed").
    return { alert: true, kind: current.status === 'DELAYED' ? 'DELAYED' : current.status === 'EARLY' ? 'EARLY' : 'ON_TIME' };
}
