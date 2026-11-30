// lib/ops/check.ts
//
// One check of one guest flight - what a QStash checkpoint and the "Refresh now"
// button both run. Dependencies are injected so every rule is testable without a
// database, provider, mail or SMS service.
//
// Order of events:
//   1. scheduled only: claim the checkpoint (nextCheckAt must still equal the
//      message's runAt). A duplicate, superseded or deleted flight is STALE and
//      costs nothing - no provider call, no alert.
//   2. facts: reuse a snapshot another flight fetched in the last 15 minutes,
//      else one provider lookup through the existing quota-guarded client.
//      Provider trouble keeps the old facts; the next checkpoint tries again.
//   3. alert, only on a meaningful change from what the operator was last told
//      (lib/ops/alertPolicy.ts). The "last told" baseline moves only when at
//      least one channel actually delivered, so a failed send is retried at the
//      next check instead of being lost - and a delivered one is never repeated.
//   4. save, then plan and publish the next checkpoint (none once LANDED or
//      CANCELLED).
// If anything throws after the claim, the claim is released so QStash's retry
// can run the check instead of finding it already taken.

import type { FlightLookupResult } from '@/lib/flightData/client';
import type { FreshSnapshot, OpsRecord } from '@/lib/ops/api';
import type { OpsLimits } from '@/lib/ops/limits';
import { decideAlert } from '@/lib/ops/alertPolicy';
import { buildAlert } from '@/lib/ops/alertMessages';
import { isFinishedStatus, nextCheckpoint, planningArrival, TAIL_INTERVAL_MS, TAIL_WINDOW_MS } from '@/lib/ops/checkpoints';
import { snapshotFromFlight, type OpsSnapshot, type OpsStatus } from '@/lib/ops/status';
import type { SmsResult } from '@/lib/ops/sms';

/** A flight another guest's check fetched this recently is reused instead of calling the provider. */
export const CHECK_REUSE_MS = 15 * 60 * 1000;

export interface CheckableFlight extends OpsRecord {
    ownerEmail: string | null;
}

export interface CheckPatch {
    snapshot?: OpsSnapshot;
    lastCheckedAt?: Date;
    nextCheckAt: Date | null;
    alerted?: { status: OpsStatus; delayMinutes: number | null; at: Date };
}

export type ClaimResult = 'CLAIMED' | 'BUSY' | 'STALE';
export const CLAIM_LEASE_MS = 2 * 60 * 1000;
/** nextCheckAt while the checkpoint `runAt` is being run. */
export const leaseMarker = (runAt: Date): Date => new Date(runAt.getTime() + 1);

export interface CheckStore {
    findForCheck(id: string): Promise<CheckableFlight | null>;
    /**
     * Atomically takes the checkpoint `runAt` by moving nextCheckAt to a lease
     * marker, so a run that dies midway leaves something to recover. BUSY: another
     * run holds it; one idle longer than CLAIM_LEASE_MS can be taken again.
     */
    claimCheck(id: string, runAt: Date, now: Date): Promise<ClaimResult>;
    /** Puts runAt back after a failed run, only where nothing else has been planned since. */
    releaseClaim(id: string, runAt: Date): Promise<void>;
    findFreshSnapshot(flightNumber: string, flightDate: string, arrivalAirport: string | null, since: Date, excludeId?: string): Promise<FreshSnapshot | null>;
    saveCheck(id: string, patch: CheckPatch): Promise<void>;
}

export type EmailSendResult = { success: boolean; mocked?: boolean; error?: string };

export interface CheckDeps {
    store: CheckStore;
    limits: OpsLimits;
    lookup(flightNumber: string, date: string, arrivalAirport: string | null): Promise<FlightLookupResult>;
    sendEmail(to: string, subject: string, text: string, html: string): Promise<EmailSendResult>;
    sendSms(to: string | null, body: string): Promise<SmsResult>;
    publishCheck(flightId: string, runAt: Date): Promise<void>;
    shareUrl(token: string): string;
    now?: () => Date;
}

// STORED: a finished flight whose final alert has not been delivered yet.
type Facts = 'PROVIDER' | 'REUSED' | 'STORED' | 'UNCHANGED_PROVIDER_ISSUE';
type EmailState = 'SENT' | 'FAILED' | 'LIMITED' | 'NO_RECIPIENT' | 'NOT_ATTEMPTED';
type SmsState = SmsResult['outcome'] | 'LIMITED' | 'NOT_ATTEMPTED';

export type CheckOutcome =
    | { result: 'STALE' }                       // duplicate / superseded / deleted: nothing done
    | { result: 'BUSY' }                        // another run holds this checkpoint: retry later
    | { result: 'FINISHED' }                    // already landed or cancelled: nothing done
    | {
        result: 'CHECKED';
        facts: Facts;
        alert: 'NONE' | 'SENT' | 'NOT_DELIVERED';
        email: EmailState;
        sms: SmsState;
        nextCheckAt: string | null;
    };

const snapshotOf = (f: OpsRecord): OpsSnapshot => ({
    origin: f.origin, destination: f.destination, scheduledArrival: f.scheduledArrival, estimatedArrival: f.estimatedArrival,
    status: f.status, terminal: f.terminal, gate: f.gate, delayMinutes: f.delayMinutes,
});

export async function runOpsCheck(
    deps: CheckDeps,
    flightId: string,
    opts: { runAt?: Date; manual?: boolean } = {},
): Promise<CheckOutcome> {
    const now = deps.now?.() ?? new Date();
    const { store } = deps;
    const scheduled = opts.runAt !== undefined && !opts.manual;

    if (scheduled) {
        const claim = await store.claimCheck(flightId, opts.runAt!, now);
        if (claim !== 'CLAIMED') return { result: claim };
    }

    try {
        const flight = await store.findForCheck(flightId);
        if (!flight) return { result: 'STALE' };
        const finished = isFinishedStatus(flight.status);
        const untold = finished && flight.lastAlertStatus !== flight.status;
        if (finished && !untold) {
            await store.saveCheck(flightId, { nextCheckAt: null });
            return { result: 'FINISHED' };
        }

        // 2. facts
        let snapshot = snapshotOf(flight);
        let facts: Facts = untold ? 'STORED' : 'UNCHANGED_PROVIDER_ISSUE';
        let checkedAt: Date | undefined;

        const reusable = untold ? null : await store
            .findFreshSnapshot(flight.flightNumber, flight.flightDate, flight.destination, new Date(now.getTime() - CHECK_REUSE_MS), flight.id)
            .catch(() => null);
        if (reusable) {
            const { checkedAt: fetchedAt, ...reused } = reusable;
            snapshot = reused;
            facts = 'REUSED';
            checkedAt = fetchedAt;
        } else if (!untold && (await deps.limits.reserve('lookup', flight.userId))) {
            let result: FlightLookupResult;
            try {
                result = await deps.lookup(flight.flightNumber, flight.flightDate, flight.destination);
            } catch (error) {
                console.error(`[ops-check] provider lookup threw for ${flight.flightNumber}`, error);
                result = { ok: false, code: 'EXCEPTION', message: 'lookup failed' };
            }
            if (result.ok) {
                snapshot = snapshotFromFlight(result.flight);
                facts = 'PROVIDER';
                checkedAt = now;
            } else {
                console.warn(`[ops-check] ${flight.flightNumber} ${flight.flightDate}: ${result.code} - keeping the last known facts`);
            }
        }

        // 3. alert
        let alert: 'NONE' | 'SENT' | 'NOT_DELIVERED' = 'NONE';
        let email: EmailState = 'NOT_ATTEMPTED';
        let sms: SmsState = 'NOT_ATTEMPTED';
        let alerted: CheckPatch['alerted'];

        const decision = facts === 'UNCHANGED_PROVIDER_ISSUE'
            ? ({ alert: false } as const)
            : decideAlert({ status: flight.lastAlertStatus, delayMinutes: flight.lastAlertDelayMinutes }, { status: snapshot.status, delayMinutes: snapshot.delayMinutes });

        if (decision.alert) {
            const content = buildAlert(decision.kind, { ...flight, ...snapshot }, deps.shareUrl(flight.shareToken));
            const to = flight.alertEmail ?? flight.ownerEmail;

            if (to && !(await deps.limits.reserve('email', flight.userId))) {
                email = 'LIMITED';
            } else if (to) {
                try {
                    email = (await deps.sendEmail(to, content.subject, content.text, content.html)).success ? 'SENT' : 'FAILED';
                } catch (error) {
                    console.error(`[ops-check] email threw for ${flight.flightNumber}`, error);
                    email = 'FAILED';
                }
            } else {
                email = 'NO_RECIPIENT';
                console.error(`[ops-check] no alert recipient for flight ${flight.id}`);
            }

            // Independent of the email: SMS trouble never blocks it, email trouble never blocks the SMS.
            if (flight.driverPhone && !(await deps.limits.reserve('sms', flight.userId))) {
                sms = 'LIMITED';
            } else if (flight.driverPhone) {
                try {
                    sms = (await deps.sendSms(flight.driverPhone, content.sms)).outcome;
                } catch (error) {
                    console.error(`[ops-check] sms threw for ${flight.flightNumber}`, error);
                    sms = 'FAILED';
                }
            }

            const delivered = email === 'SENT' || sms === 'SENT' || sms === 'MOCKED';
            alert = delivered ? 'SENT' : 'NOT_DELIVERED';
            if (delivered) alerted = { status: snapshot.status, delayMinutes: snapshot.delayMinutes, at: now };
        }

        // 4. save, then plan the next checkpoint
        let nextCheckAt = nextCheckpoint(now, { flightDate: flight.flightDate, ...snapshot });
        // Landed / cancelled but nobody was told: keep trying for a while.
        const retryUntil = planningArrival({ flightDate: flight.flightDate, ...snapshot }).getTime() + TAIL_WINDOW_MS;
        if (isFinishedStatus(snapshot.status) && alert === 'NOT_DELIVERED' && now.getTime() < retryUntil) {
            nextCheckAt = new Date(now.getTime() + TAIL_INTERVAL_MS);
        }
        await store.saveCheck(flightId, {
            ...(facts === 'PROVIDER' || facts === 'REUSED' ? { snapshot, lastCheckedAt: checkedAt } : {}),
            nextCheckAt,
            alerted,
        });
        if (nextCheckAt) await deps.publishCheck(flightId, nextCheckAt);

        return { result: 'CHECKED', facts, alert, email, sms, nextCheckAt: nextCheckAt?.toISOString() ?? null };
    } catch (error) {
        if (scheduled) await store.releaseClaim(flightId, opts.runAt!).catch(() => undefined);
        throw error;
    }
}

