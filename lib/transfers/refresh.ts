// lib/transfers/refresh.ts
//
// One run of the refresh job: recheck due flights, record what changed, email
// pending alerts, then schedule the next wake-ups. Safe to run repeatedly and
// concurrently.

import type { NormalizedFlight } from '@/lib/flightData/aerodatabox';
import type { FlightMovementsResult } from '@/lib/flightData/client';
import type { CheckKind } from '@/lib/flightData/quotaPolicy';
import { buildAlertEmail, describeChange } from '@/lib/transfers/alerts';
import type { OpsCapDecision } from '@/lib/transfers/lookupCap';
import type { DueFlight, RefreshStore } from '@/lib/transfers/refreshStore';
import { GIVE_UP_AFTER_ARRIVAL_MIN, MAX_REFRESHES_PER_FLIGHT, nextCheckAt, retryAt } from '@/lib/transfers/schedule';
import { deriveArrival, signedDelayMinutes } from '@/lib/transfers/status';
import { WAKE_HORIZON_MS } from '@/lib/transfers/wake';

const MINUTE = 60_000;
const LEASE_MIN = 15;
const FAILED_RETRY_MIN = 20;
const BLOCKED_RETRY_MIN = 60;
const SAME_LEG_WINDOW_MS = 12 * 60 * MINUTE;
export const MAX_FLIGHTS_PER_RUN = 20;
export const MAX_ALERT_ATTEMPTS = 3;

export interface RefreshDeps {
    store: RefreshStore;
    lookup: (flightNumber: string, date: string, kind: CheckKind) => Promise<FlightMovementsResult>;
    reserveRefresh: (userId: string, now: Date) => Promise<OpsCapDecision>;
    sendEmail: (message: ReturnType<typeof buildAlertEmail>) => Promise<{ success: boolean }>;
    /** Absolute URL of an app path. */
    url: (path: string) => string;
    /** Asks to be run again at these times. Must not throw. */
    scheduleWakes: (times: Date[], now: Date) => Promise<void>;
    now?: () => Date;
}

export interface RefreshSummary {
    checked: number; failed: number; blocked: number; expired: number; alertsSent: number; alertsFailed: number;
}

// The tracked leg among those the provider returned; never another route's times.
function findLeg(flights: NormalizedFlight[], tracked: DueFlight): NormalizedFlight | null {
    const distance = (f: NormalizedFlight) => f.scheduledArrivalUtc
        ? Math.abs(Date.parse(f.scheduledArrivalUtc) - tracked.scheduledArrival.getTime())
        : Infinity;
    return flights
        .filter((f) => f.origin.iata === tracked.origin
            && (f.destination.iata === tracked.destination || f.status === 'diverted')
            && distance(f) <= SAME_LEG_WINDOW_MS)
        .sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

async function applyLeg(deps: RefreshDeps, flight: DueFlight, leg: NormalizedFlight, now: Date) {
    const fresh = deriveArrival(leg);
    const scheduledArrival = fresh.scheduledArrival ?? flight.scheduledArrival;
    // A response without usable information must not erase what is known.
    const status = fresh.status ?? flight.status;
    const estimatedArrival = status === 'CANCELLED' ? null : fresh.estimatedArrival ?? flight.estimatedArrival;
    const arrival = estimatedArrival ?? scheduledArrival;
    const terminal = leg.arrivalTerminal ?? flight.terminal;
    const refreshCount = flight.refreshCount + 1;
    const message = describeChange(
        { status: flight.status, alertedArrival: flight.alertedArrival ?? flight.scheduledArrival, terminal: flight.terminal },
        { status, arrival, terminal, timeZone: flight.destinationTimeZone },
    );

    await deps.store.save(flight.id, {
        scheduledArrival,
        estimatedArrival,
        status,
        terminal,
        gate: leg.arrivalGate ?? flight.gate,
        delayMinutes: status === 'CANCELLED' ? null : signedDelayMinutes(scheduledArrival, estimatedArrival),
        lastCheckedAt: now,
        refreshCount,
        nextCheckAt: nextCheckAt({ expectedArrival: arrival, status, refreshCount, now }),
        ...(message
            ? { alertMessage: message, alertAt: now, alertPending: true, alertAttempts: 0, alertedArrival: arrival }
            : {}),
    });
}

// After a check that brought nothing back.
async function retryLater(deps: RefreshDeps, flight: DueFlight, now: Date, delayMinutes: number, usedCall: boolean) {
    const refreshCount = flight.refreshCount + (usedCall ? 1 : 0);
    const expected = flight.estimatedArrival ?? flight.scheduledArrival;
    await deps.store.save(flight.id, {
        refreshCount,
        nextCheckAt: refreshCount >= MAX_REFRESHES_PER_FLIGHT ? null : retryAt(expected, now, delayMinutes),
    });
}

async function checkGroup(deps: RefreshDeps, flights: DueFlight[], now: Date, summary: RefreshSummary) {
    const [first] = flights;
    if ((await deps.reserveRefresh(first.userId, now)) !== 'OK') {
        summary.blocked += flights.length;
        for (const f of flights) await retryLater(deps, f, now, BLOCKED_RETRY_MIN, false);
        return;
    }
    // Same priority as an early consumer checkpoint: gives way when the quota is critical.
    const result = await deps.lookup(first.flightNumber, first.flightDate, 'DEP_MINUS_3H');
    if (!result.ok) {
        const blocked = result.code === 'QUOTA_BLOCKED';
        summary[blocked ? 'blocked' : 'failed'] += flights.length;
        for (const f of flights) {
            await retryLater(deps, f, now, blocked ? BLOCKED_RETRY_MIN : FAILED_RETRY_MIN, !blocked);
        }
        return;
    }
    for (const flight of flights) {
        const leg = findLeg(result.flights, flight);
        if (leg) {
            await applyLeg(deps, flight, leg, now);
            summary.checked++;
        } else {
            summary.failed++;
            await retryLater(deps, flight, now, FAILED_RETRY_MIN, true);
        }
    }
}

async function sendAlerts(deps: RefreshDeps, summary: RefreshSummary) {
    for (const alert of await deps.store.listPendingAlerts(MAX_FLIGHTS_PER_RUN)) {
        if (!(await deps.store.claimAlert(alert))) continue;
        let sent = false;
        try {
            sent = (await deps.sendEmail(buildAlertEmail({
                to: alert.user.email,
                flightNumber: alert.flightNumber,
                guestName: alert.guestName,
                message: alert.alertMessage ?? '',
                boardUrl: deps.url('/ops'),
                driverUrl: deps.url(`/ops/share/${alert.shareToken}`),
            }))).success;
        } catch (error) {
            console.error(`[OpsRefresh] alert for flight ${alert.id} failed`, error);
        }
        if (sent) summary.alertsSent++;
        else summary.alertsFailed++;
        // The message stays visible on the board even when email is given up on.
        if (sent || alert.alertAttempts + 1 >= MAX_ALERT_ATTEMPTS) await deps.store.finishAlert(alert);
    }
}

/** `sweep`: the daily run, which also schedules every check coming up. */
export async function runRefresh(input: RefreshDeps, options: { sweep?: boolean } = {}): Promise<RefreshSummary> {
    const wakes: Date[] = [];
    const deps: RefreshDeps = {
        ...input,
        store: {
            ...input.store,
            save: async (id, data) => {
                await input.store.save(id, data);
                if (data.nextCheckAt instanceof Date) wakes.push(data.nextCheckAt);
            },
        },
    };
    const now = deps.now?.() ?? new Date();
    const summary: RefreshSummary = { checked: 0, failed: 0, blocked: 0, expired: 0, alertsSent: 0, alertsFailed: 0 };

    // Guests on the same flight share one provider call.
    const groups = new Map<string, DueFlight[]>();
    const due = await deps.store.listDue(now, MAX_FLIGHTS_PER_RUN);
    // A full batch may have left flights behind: come straight back.
    if (due.length === MAX_FLIGHTS_PER_RUN) wakes.push(now);
    for (const flight of due) {
        if (!(await deps.store.claim(flight, new Date(now.getTime() + LEASE_MIN * MINUTE)))) continue;
        const arrival = flight.estimatedArrival ?? flight.scheduledArrival;
        // After an outage, do not spend calls on arrivals that are long over.
        if (now.getTime() > arrival.getTime() + GIVE_UP_AFTER_ARRIVAL_MIN * MINUTE) {
            await deps.store.save(flight.id, { nextCheckAt: null });
            summary.expired++;
            continue;
        }
        const key = `${flight.flightNumber}|${flight.flightDate}`;
        groups.set(key, [...(groups.get(key) ?? []), flight]);
    }

    for (const flights of groups.values()) {
        // One broken flight must not stop the rest of the run.
        try {
            await checkGroup(deps, flights, now, summary);
        } catch (error) {
            summary.failed += flights.length;
            wakes.push(new Date(now.getTime() + LEASE_MIN * MINUTE));
            console.error(`[OpsRefresh] ${flights[0].flightNumber} ${flights[0].flightDate} failed`, error);
        }
    }

    await sendAlerts(deps, summary);
    if (summary.alertsFailed > 0) wakes.push(new Date(now.getTime() + FAILED_RETRY_MIN * MINUTE));
    if (options.sweep) {
        wakes.push(...await deps.store.listCheckTimes(new Date(now.getTime() + WAKE_HORIZON_MS)));
    }
    await deps.scheduleWakes(wakes, now);
    return summary;
}
