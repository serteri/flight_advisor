import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { lookupFlightMovements } from '@/lib/flightData/client';
import { createOpsFlightHandlers, type HandlerDeps } from '@/lib/transfers/handlers';
import { reserveOpsLookup } from '@/lib/transfers/lookupCap';
import { getSharedFlight, listBoard, SHARE_LINK_TTL_MS } from '@/lib/transfers/service';
import {
    createOpsFlightStore, SHARED_SELECT, type NewOpsFlight, type OpsFlightStore, type OwnerFlight,
} from '@/lib/transfers/store';

const NOW = new Date('2026-01-15T08:00:00.000Z');
const DATE = '2026-01-15';

// An in-memory Prisma delegate: the tests run the real store, so the WHERE and
// SELECT clauses it builds are what decides who sees what.
type Select = Record<string, boolean>;
type Args = { where: Record<string, string>; select: Select };

function fakeDb() {
    type Row = NewOpsFlight & { id: string };
    const rows: Row[] = [];
    const pick = (row: Row, select: Record<string, boolean>) =>
        Object.fromEntries(Object.keys(select).map((k) => [k, (row as Record<string, unknown>)[k] ?? null]));
    const opsFlight = {
        findMany: async ({ where, select }: Args) =>
            rows.filter((r) => r.userId === where.userId).map((r) => pick(r, select)),
        create: async ({ data, select }: { data: NewOpsFlight; select: Select }) => {
            const row = { ...data, id: `f${rows.length + 1}` };
            rows.push(row);
            return pick(row, select);
        },
        deleteMany: async ({ where }: Args) => {
            assert.ok(where.id && where.userId, 'delete must be scoped by id AND userId');
            const i = rows.findIndex((r) => r.id === where.id && r.userId === where.userId);
            if (i >= 0) rows.splice(i, 1);
            return { count: i >= 0 ? 1 : 0 };
        },
        findUnique: async ({ where, select }: Args) => {
            const row = rows.find((r) => r.shareToken === where.shareToken);
            return row ? pick(row, select) : null;
        },
    };
    return { rows, db: { opsFlight } as unknown as Parameters<typeof createOpsFlightStore>[0] };
}

function setup(overrides: Partial<HandlerDeps> = {}) {
    const { rows, db } = fakeDb();
    const store: OpsFlightStore = createOpsFlightStore(db);
    const calls = { lookup: 0, reserve: 0 };
    let userId: string | null = 'alice';
    const deps: HandlerDeps = {
        getUserId: async () => userId,
        store,
        lookup: async (n, d, kind) => { calls.lookup++; return lookupFlightMovements(n, d, kind); },
        reserveLookup: async () => { calls.reserve++; return 'OK'; },
        now: () => NOW,
        ...overrides,
    };
    return { rows, deps, calls, handlers: createOpsFlightHandlers(deps), as: (id: string | null) => { userId = id; } };
}

const post = (body: unknown, contentType = 'application/json') =>
    new Request('http://localhost/api/ops/flights', {
        method: 'POST', headers: { 'content-type': contentType }, body: JSON.stringify(body),
    });

const BODY = {
    flightNumber: 'xx 1180', flightDate: DATE, guestName: 'Guest One', driverName: 'Driver', driverPhone: '+100000000',
    pickupNote: 'Meet at arrivals',
};

test('ops API: every method returns 401 without a session and touches nothing', async () => {
    const s = setup();
    await s.handlers.create(post(BODY));
    s.calls.lookup = 0;
    s.calls.reserve = 0;
    s.as(null);
    assert.equal((await s.handlers.list()).status, 401);
    assert.equal((await s.handlers.create(post(BODY))).status, 401);
    assert.equal((await s.handlers.remove('f1')).status, 401);
    assert.equal(s.rows.length, 1);
    assert.deepEqual(s.calls, { lookup: 0, reserve: 0 });
});

test('ops API: POST stores the flight for the session user with looked-up arrival data', async () => {
    const s = setup();
    // A userId in the body is ignored.
    const response = await s.handlers.create(post({ ...BODY, userId: 'mallory', shareToken: 'chosen' }));
    assert.equal(response.status, 201);
    const row = s.rows[0];
    assert.equal(row.userId, 'alice');
    assert.equal(row.flightNumber, 'XX1180');
    assert.equal(row.status, 'LANDED');
    assert.equal(row.destination, 'JFK');
    assert.equal(row.terminal, '1');
    assert.equal(row.delayMinutes, 185);
    assert.match(row.shareToken, /^[A-Za-z0-9_-]{43}$/);
});

test('ops API: users only list and delete their own flights', async () => {
    const s = setup();
    await s.handlers.create(post(BODY));

    s.as('bob');
    assert.deepEqual((await (await s.handlers.list()).json()).flights, []);
    assert.equal((await s.handlers.remove('f1')).status, 404);
    assert.equal(s.rows.length, 1);

    s.as('alice');
    assert.equal((await (await s.handlers.list()).json()).flights.length, 1);
    assert.equal((await s.handlers.remove('f1')).status, 200);
    assert.equal(s.rows.length, 0);
});

test('ops API: bad input and non-JSON never spend a provider call', async () => {
    const s = setup();
    assert.equal((await s.handlers.create(post({ ...BODY, guestName: ' ' }))).status, 400);
    assert.equal((await s.handlers.create(post({ ...BODY, flightNumber: '12' }))).status, 400);
    assert.equal((await s.handlers.create(post({ ...BODY, flightDate: '2025-01-01' }))).status, 400);
    assert.equal((await s.handlers.create(post(BODY, 'text/plain'))).status, 415);
    assert.deepEqual(s.calls, { lookup: 0, reserve: 0 });
});

test('ops API: lookup errors and caps are reported and nothing is stored', async () => {
    const missing = setup();
    assert.equal((await missing.handlers.create(post({ ...BODY, flightNumber: 'XX404' }))).status, 404);

    const blocked = setup({ lookup: async () => ({ ok: false, code: 'QUOTA_BLOCKED', message: 'internal detail' }) });
    const response = await blocked.handlers.create(post(BODY));
    assert.equal(response.status, 503);
    assert.doesNotMatch(JSON.stringify(await response.json()), /internal detail/);

    const capped = setup({ reserveLookup: async () => 'USER_DAILY_LIMIT' });
    assert.equal((await capped.handlers.create(post(BODY))).status, 429);
    assert.equal(capped.calls.lookup, 0);

    assert.equal(missing.rows.length + blocked.rows.length + capped.rows.length, 0);
});

test('ops API: a number with several legs needs the arrival airport', async () => {
    const s = setup();
    const ambiguous = await s.handlers.create(post({ ...BODY, flightNumber: 'XX2020' }));
    assert.equal(ambiguous.status, 409);
    assert.deepEqual((await ambiguous.json()).airports.sort(), ['FRA', 'JFK']);
    assert.equal((await s.handlers.create(post({ ...BODY, flightNumber: 'XX2020', arrivalAirport: 'jfk' }))).status, 201);
    assert.equal(s.rows[0].origin, 'FRA');
    assert.equal((await s.handlers.create(post({ ...BODY, flightNumber: 'XX2020', arrivalAirport: 'LHR' }))).status, 422);
});

test('share: a valid token returns only driver-safe fields, without any session', async () => {
    const s = setup();
    await s.handlers.create(post(BODY));
    s.as(null);
    const shared = await getSharedFlight(s.deps, s.rows[0].shareToken);
    assert.ok(shared);
    assert.equal(shared.guestName, 'Guest One');
    assert.deepEqual(Object.keys(shared).sort(), Object.keys(SHARED_SELECT).sort());
    for (const secret of ['id', 'userId', 'driverName', 'driverPhone', 'shareToken']) {
        assert.ok(!(secret in shared), `${secret} must not be shared`);
    }
});

test('share: unknown, malformed, deleted and expired tokens give nothing', async () => {
    const s = setup();
    await s.handlers.create(post(BODY));
    const token = s.rows[0].shareToken;
    assert.equal(await getSharedFlight(s.deps, 'a'.repeat(43)), null);
    assert.equal(await getSharedFlight(s.deps, ''), null);
    assert.equal(await getSharedFlight(s.deps, `${token}x`), null);

    const arrival = s.rows[0].estimatedArrival as Date;
    const later = (ms: number) => ({ ...s.deps, now: () => new Date(arrival.getTime() + ms) });
    assert.ok(await getSharedFlight(later(SHARE_LINK_TTL_MS - 1000), token));
    assert.equal(await getSharedFlight(later(SHARE_LINK_TTL_MS + 1000), token), null);

    await s.handlers.remove('f1');
    assert.equal(await getSharedFlight(s.deps, token), null);
});

test('board: past days are dropped, the rest sorted and bucketed by airport date', async () => {
    const s = setup();
    const add = (id: string, iso: string) => s.rows.push({
        id, userId: 'alice', flightNumber: 'XX1', flightDate: DATE, guestName: id, shareToken: id,
        scheduledArrival: new Date(iso), destinationTimeZone: 'Australia/Brisbane',
    });
    add('later', '2026-01-18T00:00:00Z');
    add('tomorrow', '2026-01-15T15:00:00Z'); // 16 Jan 01:00 in Brisbane
    add('today', '2026-01-15T09:00:00Z');
    add('past', '2026-01-14T09:00:00Z');
    const board = await listBoard(s.deps, 'alice');
    assert.deepEqual(board.map((f: OwnerFlight & { bucket: string }) => [f.guestName, f.bucket]),
        [['today', 'TODAY'], ['tomorrow', 'TOMORROW'], ['later', 'LATER']]);
});

test('lookup caps: per user per day first, then the module month', async () => {
    const used = new Map<string, number>();
    const store = {
        takeSlot: async (provider: string, period: string, limit: number) => {
            const key = `${provider}|${period}`;
            const n = used.get(key) ?? 0;
            if (n >= limit) return false;
            used.set(key, n + 1);
            return true;
        },
    };
    const env = { OPS_LOOKUP_DAILY_CAP: '1', OPS_LOOKUP_MONTHLY_CAP: '2' };
    assert.equal(await reserveOpsLookup(store, 'a', NOW, env), 'OK');
    assert.equal(await reserveOpsLookup(store, 'a', NOW, env), 'USER_DAILY_LIMIT');
    assert.equal(await reserveOpsLookup(store, 'b', NOW, env), 'OK');
    assert.equal(await reserveOpsLookup(store, 'c', NOW, env), 'MODULE_MONTHLY_LIMIT');
});

test('driver links stay out of analytics', () => {
    const layout = readFileSync('app/[locale]/layout.tsx', 'utf8');
    assert.match(layout, /indexOf\('\/ops\/share\/'\) === -1\) \{\s+gtag\('config'/);
});
