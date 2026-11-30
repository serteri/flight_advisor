import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import {
    handleCreate, handleDelete, handleList, MAX_ADDS_PER_DAY, serializeOpsFlight,
    type OpsCreateData, type OpsDeps, type OpsRecord, type OpsStore,
} from '@/lib/ops/api';
import { getShareView, isShareTokenShape, newShareToken, shareExpiry, toShareView, type ShareRecord } from '@/lib/ops/shareView';
import { deriveStatus, selectBoard, snapshotFromFlight } from '@/lib/ops/status';
import { validateOpsFlightInput } from '@/lib/ops/validation';
import { lookupOpsFlight } from '@/lib/ops/lookup';
import { parseAeroDataBoxResponse } from '@/lib/flightData/aerodatabox';
import { getMockAeroDataBoxPayload } from '@/lib/flightData/mock';
import type { FlightLookupResult } from '@/lib/flightData/client';

const NOW = new Date('2026-12-01T08:00:00Z');
const TODAY = '2026-12-01';

function memoryStore(seed: OpsRecord[] = []) {
    const rows = [...seed];
    const calls: string[] = [];
    let id = 0;
    const store: OpsStore = {
        async create(data: OpsCreateData) {
            calls.push('create');
            const row = { ...data, id: `f${++id}`, createdAt: NOW } as OpsRecord;
            rows.push(row);
            return row;
        },
        async listForUser(userId, from, to) {
            calls.push(`list:${userId}`);
            return rows.filter((r) => r.userId === userId && r.flightDate >= from && r.flightDate <= to);
        },
        async deleteOwned(rid, userId) {
            calls.push(`delete:${userId}`);
            const i = rows.findIndex((r) => r.id === rid && r.userId === userId);
            if (i < 0) return false;
            rows.splice(i, 1);
            return true;
        },
        async countCreatedSince(userId) { return rows.filter((r) => r.userId === userId).length; },
        async countFromDate(userId) { return rows.filter((r) => r.userId === userId).length; },
        async findFreshSnapshot() { return null; },
        async claimManualRefresh() { return { status: 'NOT_FOUND' as const }; },
    };
    return { store, rows, calls };
}

const flightFor = (flightNumber: string, date = TODAY) => {
    const flight = parseAeroDataBoxResponse(getMockAeroDataBoxPayload(flightNumber, date), flightNumber, date, 'MOCK');
    assert.ok(flight);
    return flight;
};

function deps(over: Partial<OpsDeps> & { userId?: string | null; store?: OpsStore } = {}) {
    const lookups: string[] = [];
    const d: OpsDeps = {
        getUserId: async () => (over.userId === undefined ? 'u1' : over.userId),
        store: over.store ?? memoryStore().store,
        limits: over.limits ?? { reserve: async () => true },
        lookup: over.lookup ?? (async (n, date) => { lookups.push(n); return { ok: true, flight: flightFor(n, date) }; }),
        now: () => NOW,
    };
    return { d, lookups };
}

const record = (userId: string, id: string, over: Partial<OpsRecord> = {}): OpsRecord => ({
    id, userId, flightNumber: 'XX1000', flightDate: TODAY, guestName: 'Guest', driverName: 'Dan', driverPhone: '+61400000000',
    pickupNote: 'Sign: SMITH', origin: 'FRA', destination: 'MAD', scheduledArrival: new Date('2026-12-01T10:00:00Z'),
    estimatedArrival: new Date('2026-12-01T10:00:00Z'), status: 'ON_TIME', terminal: '1', gate: 'A2', delayMinutes: 0,
    shareToken: newShareToken(), lastCheckedAt: NOW, createdAt: NOW,
    alertEmail: null, lastAlertStatus: 'ON_TIME', lastAlertDelayMinutes: 0, lastAlertedAt: null, nextCheckAt: null, lastManualRefreshAt: null, ...over,
});

// ── auth ────────────────────────────────────────────────────────────────────

test('no session: create, list and delete answer 401 and never touch storage or the provider', async () => {
    const mem = memoryStore([record('u1', 'a')]);
    const { d, lookups } = deps({ userId: null, store: mem.store });
    assert.equal((await handleCreate(d, { flightNumber: 'XX1000', flightDate: TODAY })).status, 401);
    assert.equal((await handleList(d, 'UTC')).status, 401);
    assert.equal((await handleDelete(d, 'a')).status, 401);
    assert.deepEqual(mem.calls, []);
    assert.deepEqual(lookups, []);
    assert.equal(mem.rows.length, 1);
});

// ── ownership ───────────────────────────────────────────────────────────────

test('create: the owner is the session user, whatever the body claims', async () => {
    const mem = memoryStore();
    const { d } = deps({ userId: 'u1', store: mem.store });
    const res = await handleCreate(d, { flightNumber: 'xx1000', flightDate: TODAY, userId: 'attacker', shareToken: 'x'.repeat(32), id: 'evil' });
    assert.equal(res.status, 201);
    assert.equal(mem.rows[0].userId, 'u1');
    assert.notEqual(mem.rows[0].shareToken, 'x'.repeat(32));
    assert.notEqual(mem.rows[0].id, 'evil');
    assert.equal(mem.rows[0].flightNumber, 'XX1000');
});

test('list: only the caller\'s flights, even when another user has flights the same day', async () => {
    const mem = memoryStore([record('u1', 'mine'), record('u2', 'theirs')]);
    const res = await handleList(deps({ userId: 'u1', store: mem.store }).d, 'UTC');
    assert.equal(res.status, 200);
    assert.deepEqual((res.body as { flights: { id: string }[] }).flights.map((f) => f.id), ['mine']);
});

test('delete: another user\'s record answers 404 and survives; a missing one answers the same', async () => {
    const mem = memoryStore([record('u2', 'theirs'), record('u1', 'mine')]);
    const { d } = deps({ userId: 'u1', store: mem.store });
    const other = await handleDelete(d, 'theirs');
    const missing = await handleDelete(d, 'nope');
    assert.equal(other.status, 404);
    assert.deepEqual(other.body, missing.body);
    assert.ok(mem.rows.some((r) => r.id === 'theirs'));
    assert.equal((await handleDelete(d, 'mine')).status, 200);
    assert.ok(!mem.rows.some((r) => r.id === 'mine'));
});

// ── create behaviour ────────────────────────────────────────────────────────

test('create: provider facts populate arrival time, terminal and status', async () => {
    const mem = memoryStore();
    const res = await handleCreate(deps({ store: mem.store }).d, { flightNumber: 'XX1180', flightDate: TODAY, guestName: 'A. Guest' });
    assert.equal(res.status, 201);
    const { flight, lookup } = res.body as { flight: ReturnType<typeof serializeOpsFlight>; lookup: string };
    assert.equal(lookup, 'VERIFIED');
    assert.equal(flight.status, 'LANDED');            // the XX1180 fixture has arrived, 185 min late
    assert.ok((flight.delayMinutes ?? 0) >= 180);
    assert.ok(flight.scheduledArrival && flight.estimatedArrival);
    assert.ok(mem.rows[0].lastCheckedAt);
});

test('create: cancelled flight is CANCELLED', async () => {
    const mem = memoryStore();
    await handleCreate(deps({ store: mem.store }).d, { flightNumber: 'XX1300', flightDate: TODAY });
    assert.equal(mem.rows[0].status, 'CANCELLED');
});

test('create: quota/provider trouble still saves the flight, unverified, and says so', async () => {
    for (const [code, expected] of [['QUOTA_BLOCKED', 'QUOTA'], ['HTTP_ERROR', 'UNAVAILABLE'], ['MISSING_CREDENTIALS', 'UNAVAILABLE']] as const) {
        const mem = memoryStore();
        const lookup = async (): Promise<FlightLookupResult> => ({ ok: false, code, message: code });
        const res = await handleCreate(deps({ store: mem.store, lookup }).d, { flightNumber: 'XX1000', flightDate: TODAY });
        assert.equal(res.status, 201);
        assert.equal((res.body as { lookup: string }).lookup, expected);
        assert.equal(mem.rows[0].status, 'UNKNOWN');
        assert.equal(mem.rows[0].lastCheckedAt, null);
    }
});

test('create: a provider that throws does not fail the request', async () => {
    const mem = memoryStore();
    const lookup = async (): Promise<FlightLookupResult> => { throw new Error('boom'); };
    assert.equal((await handleCreate(deps({ store: mem.store, lookup }).d, { flightNumber: 'XX1000', flightDate: TODAY })).status, 201);
    assert.equal(mem.rows[0].status, 'UNKNOWN');
});

test('create: flight not found near departure is refused (422); far out it is saved unverified', async () => {
    const lookup = async (): Promise<FlightLookupResult> => ({ ok: false, code: 'NOT_FOUND', message: 'none' });
    const near = memoryStore();
    assert.equal((await handleCreate(deps({ store: near.store, lookup }).d, { flightNumber: 'XX404', flightDate: TODAY })).status, 422);
    assert.equal(near.rows.length, 0);
    const far = memoryStore();
    const res = await handleCreate(deps({ store: far.store, lookup }).d, { flightNumber: 'XX404', flightDate: '2027-06-01' });
    assert.equal(res.status, 201);
    assert.equal((res.body as { lookup: string }).lookup, 'NOT_PUBLISHED');
});

test('create: a fresh snapshot of the same flight is reused without a provider call', async () => {
    const mem = memoryStore();
    mem.store.findFreshSnapshot = async () => ({ ...record('u9', 'x'), checkedAt: NOW });
    const { d, lookups } = deps({ store: mem.store });
    const res = await handleCreate(d, { flightNumber: 'XX1000', flightDate: TODAY });
    assert.equal(res.status, 201);
    assert.deepEqual(lookups, []);
    const saved = mem.rows[0] as OpsRecord & Record<string, unknown>;
    assert.equal(saved.userId, 'u1');
    assert.equal(saved.guestName, null, 'only provider facts are copied from another user\'s record');
    assert.equal(saved.driverPhone, null);
});

test('create: per-user daily limit answers 429 before any provider call', async () => {
    const mem = memoryStore(Array.from({ length: MAX_ADDS_PER_DAY }, (_, i) => record('u1', `r${i}`)));
    const { d, lookups } = deps({ store: mem.store });
    const res = await handleCreate(d, { flightNumber: 'XX1000', flightDate: TODAY });
    assert.equal(res.status, 429);
    assert.deepEqual(lookups, []);
});

// ── validation ──────────────────────────────────────────────────────────────

test('validation: bad flight number, date, airport, phone and over-long text are field errors', () => {
    const bad = (b: unknown) => { const r = validateOpsFlightInput(b, NOW); assert.equal(r.ok, false); return r.ok ? null : r.field; };
    assert.equal(bad(null), 'body');
    assert.equal(bad({ flightNumber: 'nope', flightDate: TODAY }), 'flightNumber');
    assert.equal(bad({ flightNumber: 'XX1000', flightDate: '2026-02-30' }), 'flightDate');
    assert.equal(bad({ flightNumber: 'XX1000', flightDate: '2020-01-01' }), 'flightDate');
    assert.equal(bad({ flightNumber: 'XX1000', flightDate: TODAY, arrivalAirport: 'BRIS' }), 'arrivalAirport');
    assert.equal(bad({ flightNumber: 'XX1000', flightDate: TODAY, driverPhone: 'call me' }), 'driverPhone');
    assert.equal(bad({ flightNumber: 'XX1000', flightDate: TODAY, pickupNote: 'x'.repeat(301) }), 'pickupNote');
    assert.equal(bad({ flightNumber: 'XX1000', flightDate: TODAY, guestName: { $ne: 1 } }), 'guestName');
});

test('validation: text is trimmed and stripped of control characters', () => {
    const r = validateOpsFlightInput({ flightNumber: ' xx 1000 ', flightDate: TODAY, guestName: '  Ann\u0000\u0007 Lee ', pickupNote: '  ' }, NOW);
    assert.ok(r.ok);
    if (r.ok) {
        assert.equal(r.value.flightNumber, 'XX1000');
        assert.equal(r.value.guestName, 'Ann Lee');
        assert.equal(r.value.pickupNote, null);
    }
});

// ── status rules ────────────────────────────────────────────────────────────

test('status: 15+ minutes either way is notable; landed, cancelled, diverted win', () => {
    assert.equal(deriveStatus('scheduled', 14), 'ON_TIME');
    assert.equal(deriveStatus('scheduled', 15), 'DELAYED');
    assert.equal(deriveStatus('scheduled', -15), 'EARLY');
    assert.equal(deriveStatus('scheduled', -14), 'ON_TIME');
    assert.equal(deriveStatus('landed', 90), 'LANDED');
    assert.equal(deriveStatus('cancelled', 0), 'CANCELLED');
    assert.equal(deriveStatus('diverted', null), 'DIVERTED');
    assert.equal(deriveStatus('unknown', null), 'UNKNOWN');
});

test('board: today and tomorrow on the operator\'s clock, earliest arrival first', () => {
    const mk = (flightDate: string, iso: string | null) => ({ flightDate, scheduledArrival: iso ? new Date(iso) : null, estimatedArrival: null });
    const rows = [
        mk('2026-12-02', '2026-12-02T09:00:00Z'),
        mk('2026-12-01', '2026-12-01T09:00:00Z'),
        mk('2026-12-03', '2026-12-03T09:00:00Z'),   // day after tomorrow: out
        mk('2026-11-30', '2026-11-30T09:00:00Z'),   // yesterday: out
        mk('2026-12-01', null),                      // unverified: placed by its date
    ];
    const out = selectBoard(rows, NOW, 'UTC');
    assert.deepEqual(out.map((r) => r.scheduledArrival?.toISOString() ?? 'none'), ['2026-12-01T09:00:00.000Z', 'none', '2026-12-02T09:00:00.000Z']);
    // 23:30 UTC on the 1st is already the 2nd in Sydney.
    const sydney = selectBoard([mk('2026-12-01', '2026-12-01T23:30:00Z')], new Date('2026-12-01T23:00:00Z'), 'Australia/Sydney');
    assert.equal(sydney.length, 1);
    assert.deepEqual(selectBoard(rows, NOW, 'Not/AZone'), []);
});

test('snapshot: scheduled vs estimated arrival gives a signed delta', () => {
    const base = flightFor('XX1180');
    const landed = snapshotFromFlight(base);
    assert.equal(landed.status, 'LANDED');
    assert.ok(landed.delayMinutes !== null && landed.delayMinutes >= 180);
    // Same times, still in the air: the delay is what makes it DELAYED.
    assert.equal(snapshotFromFlight({ ...base, status: 'active' }).status, 'DELAYED');
    // Early arrival is negative and EARLY.
    const onTime = flightFor('XX1000');
    const thirtyEarly = new Date(Date.parse(onTime.scheduledArrivalUtc!) - 30 * 60000).toISOString();
    const early = snapshotFromFlight({ ...onTime, status: 'active', revisedArrivalUtc: thirtyEarly, predictedArrivalUtc: null, runwayArrivalUtc: null });
    assert.equal(early.status, 'EARLY');
    assert.equal(early.delayMinutes, -30);
});

// ── leg selection via the existing client ───────────────────────────────────

test('lookup: a multi-leg number is read for the requested arrival airport', async () => {
    const date = TODAY;
    const calls: string[] = [];
    const client = {
        lookupFlight: async (n: string, d: string, _k: unknown, opts?: { leg?: { origin: string; destination: string } }): Promise<FlightLookupResult> => {
            calls.push(`flight:${opts?.leg ? `${opts.leg.origin}-${opts.leg.destination}` : 'none'}`);
            const f = parseAeroDataBoxResponse(getMockAeroDataBoxPayload(n, d), n, d, 'MOCK', opts?.leg);
            return f ? { ok: true, flight: f } : { ok: false, code: 'NOT_FOUND', message: '' };
        },
        lookupFlightLegs: async (n: string, d: string) => {
            calls.push('legs');
            const { parseLegs } = await import('@/lib/flightData/legs');
            return { ok: true as const, legs: parseLegs(getMockAeroDataBoxPayload(n, d)) };
        },
    };
    const r = await lookupOpsFlight('XX2020', date, 'JFK', client as never);
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.flight.destination.iata, 'JFK');
    const none = await lookupOpsFlight('XX2020', date, 'LHR', client as never);
    assert.ok(!none.ok && none.code === 'NOT_FOUND');
    const plain = await lookupOpsFlight('XX1000', date, null, client as never);
    assert.ok(plain.ok);
});

// ── driver share view ───────────────────────────────────────────────────────

const shareRecord = (over: Partial<ShareRecord> = {}): ShareRecord => ({
    flightNumber: 'XX1000', flightDate: TODAY, guestName: 'Ann Lee', pickupNote: 'Sign: LEE', origin: 'FRA', destination: 'MAD',
    scheduledArrival: new Date('2026-12-01T10:00:00Z'), estimatedArrival: new Date('2026-12-01T10:25:00Z'),
    status: 'DELAYED', terminal: '2', gate: 'B4', delayMinutes: 25, lastCheckedAt: NOW, ...over,
});

test('share: tokens are 192-bit random, URL-safe and unique', () => {
    const tokens = new Set(Array.from({ length: 200 }, newShareToken));
    assert.equal(tokens.size, 200);
    for (const t of tokens) assert.ok(isShareTokenShape(t), t);
    for (const bad of ['', 'short', 'x'.repeat(31), 'x'.repeat(33), `${'x'.repeat(31)}/`, `${'x'.repeat(31)}'`, undefined, 42]) assert.equal(isShareTokenShape(bad), false);
});

test('share: valid token returns exactly the whitelisted driver fields - no owner, driver or id data', async () => {
    const token = newShareToken();
    const asked: string[] = [];
    const view = await getShareView({ findByShareToken: async (t) => { asked.push(t); return shareRecord(); } }, token, NOW);
    assert.deepEqual(asked, [token]);
    assert.ok(view);
    assert.deepEqual(Object.keys(view!).sort(), [
        'delayMinutes', 'estimatedArrival', 'flightDate', 'flightNumber', 'gate', 'guestName', 'lastCheckedAt', 'origin',
        'destination', 'pickupNote', 'scheduledArrival', 'status', 'terminal',
    ].sort());
    // Even a store that returns extra columns cannot leak them through the view.
    const leaky = { ...shareRecord(), userId: 'u1', driverPhone: '+61', driverName: 'Dan', id: 'x', shareToken: token, user: { email: 'o@x.io' } };
    const text = JSON.stringify(toShareView(leaky as ShareRecord));
    for (const secret of ['u1', '+61', 'Dan', 'o@x.io', token]) assert.ok(!text.includes(secret), secret);
});

test('share: malformed, unknown and expired tokens all give null; malformed ones never reach storage', async () => {
    let queries = 0;
    const store = { findByShareToken: async () => { queries++; return null; } };
    assert.equal(await getShareView(store, "' OR 1=1 --", NOW), null);
    assert.equal(await getShareView(store, 'short', NOW), null);
    assert.equal(queries, 0);
    assert.equal(await getShareView(store, newShareToken(), NOW), null);
    assert.equal(queries, 1);

    const rec = shareRecord();
    const live = { findByShareToken: async () => rec };
    const due = shareExpiry(rec);
    assert.ok(await getShareView(live, newShareToken(), new Date(due.getTime() - 1000)));
    assert.equal(await getShareView(live, newShareToken(), new Date(due.getTime() + 1000)), null);
});

test('share: an unverified flight expires 48h after its date ends', () => {
    const exp = shareExpiry({ flightDate: TODAY, scheduledArrival: null, estimatedArrival: null });
    assert.equal(exp.toISOString(), '2026-12-03T23:59:59.999Z');
});

// ── structure: isolation and public access ──────────────────────────────────

const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
});

test('share page and API are wired as intended: the share page never reads a session; routes delegate to the handlers', () => {
    const share = readFileSync('app/[locale]/(ops)/ops/share/[token]/page.tsx', 'utf8');
    assert.doesNotMatch(share, /@\/auth|getOpsUserId|next-auth|userId|driverPhone|driverName/);
    assert.match(share, /noindex|index: false/);
    assert.match(readFileSync('app/[locale]/(ops)/ops/page.tsx', 'utf8'), /getOpsUserId[\s\S]*redirect\(/);
    assert.match(readFileSync('app/api/ops/flights/route.ts', 'utf8'), /handleList[\s\S]*handleCreate/);
    assert.match(readFileSync('app/api/ops/flights/[id]/route.ts', 'utf8'), /handleDelete/);
    // /ops is not guarded by the proxy's dashboard rule, so the share page needs no login redirect.
    assert.doesNotMatch(readFileSync('proxy.ts', 'utf8'), /\/ops/);
});

test('isolation: ops code imports only Guardian infrastructure (QStash auth/policy/window, not-found rule), never trip/EU261/billing logic; /transfers has no compensation copy', () => {
    const files = [...walk('lib/ops'), ...walk('components/ops'), ...walk('app/[locale]/(ops)'), ...walk('app/api/ops')];
    for (const f of files) {
        const src = readFileSync(f, 'utf8');
        assert.doesNotMatch(src, /from '@\/lib\/(guardian\/(?!flightVerification|qstashAuth|qstashPolicy|publishWindow)|compensation|freemium|stripe|claims)/, f);
    }
    const landing = readFileSync('app/[locale]/(ops)/transfers/page.tsx', 'utf8');
    assert.doesNotMatch(landing, /EU\s?261|UK\s?261|compensation|claim|€\s?600|refund/i);
    assert.match(landing, /href="\/ops"/);
    assert.match(landing, /Stop paying drivers to wait at the airport/);
});

test('consumer footer is hidden on ops routes (any locale prefix) and only there', async () => {
    const { isOpsPath } = await import('@/components/ops/HideOnOpsRoutes');
    for (const p of ['/ops', '/ops/share/abc', '/transfers', '/tr/ops', '/de/transfers', '/en/ops/share/x']) assert.equal(isOpsPath(p), true, p);
    for (const p of ['/', '/pricing', '/dashboard', '/opsec', '/transfers-guide', '/blog/ops', '/my-trips', null]) assert.equal(isOpsPath(p as string | null), false, String(p));
});
