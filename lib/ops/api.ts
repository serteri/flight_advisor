// lib/ops/api.ts
//
// Request handling for /api/ops/flights, written against injected dependencies
// (session, storage, provider) so ownership and auth are testable without a
// database. The route files are thin wrappers.
//
// Rules, in the order they run: no signed-in user → 401 and nothing else
// happens; every query and delete carries the session's userId (never one from
// the request); another user's record is indistinguishable from a missing one.

import { notFoundDecision } from '@/lib/guardian/flightVerification';
import { departureFromDate } from '@/lib/flightData/formLookup';
import type { FlightLookupResult } from '@/lib/flightData/client';
import { validateOpsFlightInput } from '@/lib/ops/validation';
import { EMPTY_SNAPSHOT, addDays, localDateIn, selectBoard, snapshotFromFlight, type OpsSnapshot, type OpsStatus } from '@/lib/ops/status';
import { newShareToken } from '@/lib/ops/shareView';
import { nextCheckpoint } from '@/lib/ops/checkpoints';
import type { OpsLimits } from '@/lib/ops/limits';

/** Spend limits: guest-flight lookups draw on the AeroDataBox quota shared with trip monitoring. */
export const MAX_ADDS_PER_DAY = 40;
export const MAX_UPCOMING_FLIGHTS = 100;
/** A flight another guest already looked up this recently is reused instead of calling the provider. */
export const SNAPSHOT_REUSE_MS = 15 * 60 * 1000;

export interface OpsRecord extends OpsSnapshot {
    id: string;
    userId: string;
    flightNumber: string;
    flightDate: string;
    guestName: string | null;
    driverName: string | null;
    driverPhone: string | null;
    pickupNote: string | null;
    shareToken: string;
    lastCheckedAt: Date | null;
    createdAt: Date;
    // Phase 2: scheduled refresh + alerts
    alertEmail: string | null;
    lastAlertStatus: OpsStatus | null;
    lastAlertDelayMinutes: number | null;
    lastAlertedAt: Date | null;
    nextCheckAt: Date | null;
    lastManualRefreshAt: Date | null;
}

/** "Refresh now" is allowed once per this long per flight. */
export const MANUAL_REFRESH_GAP_MS = 10 * 60 * 1000;

/** Another flight's provider facts, with the time the provider was actually asked. */
export type FreshSnapshot = OpsSnapshot & { checkedAt: Date };

export type OpsCreateData = Omit<OpsRecord, 'id' | 'createdAt'>;

export interface OpsStore {
    create(data: OpsCreateData): Promise<OpsRecord>;
    /** Records of `userId` whose flightDate is within [fromDate, toDate]. */
    listForUser(userId: string, fromDate: string, toDate: string): Promise<OpsRecord[]>;
    /** true only when a record with this id belongs to userId and was deleted. */
    deleteOwned(id: string, userId: string): Promise<boolean>;
    countCreatedSince(userId: string, since: Date): Promise<number>;
    countFromDate(userId: string, fromDate: string): Promise<number>;
    /** Provider facts of another flight checked since `since`; `excludeId` keeps a flight from reusing its own old data. */
    findFreshSnapshot(flightNumber: string, flightDate: string, arrivalAirport: string | null, since: Date, excludeId?: string): Promise<FreshSnapshot | null>;
    /** Atomically stamps lastManualRefreshAt when the flight is the caller's and was not refreshed within `gapMs`. */
    claimManualRefresh(id: string, userId: string, now: Date, gapMs: number): Promise<{ status: 'CLAIMED' } | { status: 'TOO_SOON'; availableAt: Date } | { status: 'NOT_FOUND' }>;
}

export interface OpsDeps {
    getUserId(): Promise<string | null>;
    store: OpsStore;
    limits: OpsLimits;
    lookup(flightNumber: string, date: string, arrivalAirport: string | null): Promise<FlightLookupResult>;
    /** Hands the pending checkpoint to the scheduler (QStash) after the record is saved. Failures are its own to log. */
    publishCheck?(flightId: string, runAt: Date): Promise<void>;
    now?: () => Date;
}

export interface OpsResponse { status: number; body: unknown; headers?: Record<string, string> }

const json = (status: number, body: unknown, headers?: Record<string, string>): OpsResponse => ({ status, body, headers });
const UNAUTHORIZED = () => json(401, { error: 'Unauthorized' });

/** What the owner sees. The share token is included: it is how "Copy driver link" works. */
export function serializeOpsFlight(r: OpsRecord) {
    return {
        id: r.id,
        flightNumber: r.flightNumber,
        flightDate: r.flightDate,
        guestName: r.guestName,
        driverName: r.driverName,
        driverPhone: r.driverPhone,
        pickupNote: r.pickupNote,
        origin: r.origin,
        destination: r.destination,
        scheduledArrival: r.scheduledArrival?.toISOString() ?? null,
        estimatedArrival: r.estimatedArrival?.toISOString() ?? null,
        status: r.status as OpsStatus,
        terminal: r.terminal,
        gate: r.gate,
        delayMinutes: r.delayMinutes,
        shareToken: r.shareToken,
        lastCheckedAt: r.lastCheckedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        alertEmail: r.alertEmail,
        lastAlertedAt: r.lastAlertedAt?.toISOString() ?? null,
        nextCheckAt: r.nextCheckAt?.toISOString() ?? null,
        // When "Refresh now" works again; null = available.
        refreshAvailableAt: r.lastManualRefreshAt ? new Date(r.lastManualRefreshAt.getTime() + MANUAL_REFRESH_GAP_MS).toISOString() : null,
    };
}

export type LookupOutcome = 'VERIFIED' | 'NOT_PUBLISHED' | 'QUOTA' | 'UNAVAILABLE';

export async function handleCreate(deps: OpsDeps, body: unknown): Promise<OpsResponse> {
    const userId = await deps.getUserId();
    if (!userId) return UNAUTHORIZED();

    const now = deps.now?.() ?? new Date();
    const parsed = validateOpsFlightInput(body, now);
    if (!parsed.ok) return json(400, { error: parsed.error, field: parsed.field, code: parsed.code });
    const input = parsed.value;

    const [addedToday, upcoming] = await Promise.all([
        deps.store.countCreatedSince(userId, new Date(now.getTime() - 24 * 60 * 60 * 1000)),
        deps.store.countFromDate(userId, addDays(now.toISOString().slice(0, 10), -1)),
    ]);
    if (addedToday >= MAX_ADDS_PER_DAY) {
        return json(429, { error: `You can add up to ${MAX_ADDS_PER_DAY} guest flights per day. Try again tomorrow.`, code: 'DAILY_LIMIT' }, { 'Retry-After': '3600' });
    }
    if (upcoming >= MAX_UPCOMING_FLIGHTS) {
        return json(429, { error: `You are tracking ${MAX_UPCOMING_FLIGHTS} flights already. Remove finished ones first.`, code: 'TRACKING_LIMIT' });
    }

    // Counted separately from the rows, which the user can delete.
    if (!(await deps.limits.reserve('add', userId))) {
        return json(429, { error: 'You have reached today\'s limit for adding guest flights. Try again tomorrow.', code: 'DAILY_LIMIT' }, { 'Retry-After': '3600' });
    }

    let snapshot: OpsSnapshot = EMPTY_SNAPSHOT;
    let checkedAt: Date | null = null;
    let outcome: LookupOutcome = 'UNAVAILABLE';

    const reusable = await deps.store
        .findFreshSnapshot(input.flightNumber, input.flightDate, input.arrivalAirport, new Date(now.getTime() - SNAPSHOT_REUSE_MS))
        .catch(() => null);
    if (reusable) {
        snapshot = reusable;
        checkedAt = reusable.checkedAt;
        outcome = 'VERIFIED';
    } else if (!(await deps.limits.reserve('lookup', userId))) {
        outcome = 'QUOTA';
    } else {
        let result: FlightLookupResult;
        try {
            result = await deps.lookup(input.flightNumber, input.flightDate, input.arrivalAirport);
        } catch (error) {
            console.error('[ops] provider lookup threw', error);
            result = { ok: false, code: 'EXCEPTION', message: 'lookup failed' };
        }
        if (result.ok) {
            snapshot = snapshotFromFlight(result.flight);
            checkedAt = now;
            outcome = 'VERIFIED';
        } else if (result.code === 'NOT_FOUND') {
            // Close to departure a missing flight means a wrong number or date; further out the schedule may just not be published.
            if (notFoundDecision(departureFromDate(input.flightDate), now) === 'DEFINITE') {
                return json(422, { error: 'We could not find this flight on that date. Check the flight number and date.', code: 'FLIGHT_NOT_FOUND', field: 'flightNumber' });
            }
            outcome = 'NOT_PUBLISHED';
        } else {
            console.warn(`[ops] ${input.flightNumber} ${input.flightDate}: ${result.code} - saved unverified`);
            outcome = result.code === 'QUOTA_BLOCKED' ? 'QUOTA' : 'UNAVAILABLE';
        }
    }

    const record = await deps.store.create({
        userId,
        flightNumber: input.flightNumber,
        flightDate: input.flightDate,
        guestName: input.guestName,
        driverName: input.driverName,
        driverPhone: input.driverPhone,
        pickupNote: input.pickupNote,
        // Field by field: nothing a snapshot carries beyond provider facts can reach the new record.
        origin: snapshot.origin,
        destination: snapshot.destination,
        scheduledArrival: snapshot.scheduledArrival,
        estimatedArrival: snapshot.estimatedArrival,
        status: snapshot.status,
        terminal: snapshot.terminal,
        gate: snapshot.gate,
        delayMinutes: snapshot.delayMinutes,
        shareToken: newShareToken(),
        lastCheckedAt: checkedAt,
        alertEmail: input.alertEmail,
        // What the operator sees now is the baseline: alerts are changes from it.
        lastAlertStatus: snapshot.status === 'UNKNOWN' ? null : snapshot.status,
        lastAlertDelayMinutes: snapshot.delayMinutes,
        lastAlertedAt: null,
        nextCheckAt: nextCheckpoint(now, { flightDate: input.flightDate, ...snapshot }),
        lastManualRefreshAt: null,
    });
    if (record.nextCheckAt && deps.publishCheck) {
        await deps.publishCheck(record.id, record.nextCheckAt).catch((error) => console.error('[ops] could not schedule the first check', error));
    }
    return json(201, { flight: serializeOpsFlight(record), lookup: outcome });
}

export async function handleList(deps: OpsDeps, timeZone: string | null): Promise<OpsResponse> {
    const userId = await deps.getUserId();
    if (!userId) return UNAUTHORIZED();

    const now = deps.now?.() ?? new Date();
    const zone = timeZone || 'UTC';
    const today = localDateIn(now, zone);
    if (!today) return json(400, { error: 'Unknown time zone', field: 'tz', code: 'INVALID_TZ' });

    // One day of slack either side of today/tomorrow: the board filter works on the operator's wall clock.
    const records = await deps.store.listForUser(userId, addDays(today, -1), addDays(today, 2));
    return json(200, { timeZone: zone, flights: selectBoard(records, now, zone).map(serializeOpsFlight) });
}

export async function handleDelete(deps: OpsDeps, id: string): Promise<OpsResponse> {
    const userId = await deps.getUserId();
    if (!userId) return UNAUTHORIZED();
    const deleted = await deps.store.deleteOwned(id, userId);
    // Someone else's record and a missing one look the same.
    return deleted ? json(200, { ok: true }) : json(404, { error: 'Not found' });
}
