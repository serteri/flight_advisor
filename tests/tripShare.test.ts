import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createShare, expiryDate, hashToken, isTokenShape, listShares, MAX_ACTIVE_LINKS, newToken, revokeShare, setShareExpiry, type ShareDb } from '@/lib/sharing/shares';
import { readSharedTrip, toSharedFlights, type ShareReadDb, type SharedSource } from '@/lib/sharing/view';
import { isSecretUrlPath } from '@/components/ops/HideOnOpsRoutes';
import { isSharingOpenTo } from '@/lib/sharing/access';

const NOW = new Date('2027-01-02T00:00:00Z');
const HOUR = 3600000;

interface Row { id: string; tripId: string; tokenHash: string; expiresAt: Date; revokedAt: Date | null; createdAt: Date }

const seg = (airlineCode: string, flightNumber: string, origin: string, destination: string, dep: string, arr: string) => ({
    airlineCode, flightNumber, origin, destination, departureDate: new Date(dep.slice(0, 10)),
    scheduledDepartureUtc: new Date(dep), scheduledArrivalUtc: new Date(arr),
});
const trip: SharedSource = {
    status: 'ACTIVE', lastCheckedAt: NOW,
    snapshot: { status: 'DELAYED', delayMinutes: 25, dataQuality: 'HIGH', departureGate: '12', departureTerminal: '1' },
    segments: [seg('QF', '51', 'BNE', 'SIN', '2027-01-03T08:00Z', '2027-01-03T16:00Z'), seg('QF', '1', 'SIN', 'LHR', '2027-01-03T18:30Z', '2027-01-04T08:00Z')],
};

/** An in-memory stand-in that honours the filters the code sends. */
function fakeDb() {
    const rows: Row[] = [];
    const matches = (row: Row, where: any) => Object.entries(where).every(([key, value]: [string, any]) => {
        if (value && typeof value === 'object' && 'gt' in value) return (row as any)[key] > value.gt;
        return (row as any)[key] === value;
    });
    const db = {
        monitoredTrip: { findFirst: async ({ where }: any) => (where.id === 't1' && where.userId === 'owner' ? { segments: trip.segments } : null) },
        tripShare: {
            findMany: async ({ where }: any) => rows.filter((r) => matches(r, where)),
            count: async ({ where }: any) => rows.filter((r) => matches(r, where)).length,
            create: async ({ data }: any) => { const row = { id: `sh${rows.length + 1}`, revokedAt: null, createdAt: NOW, ...data }; rows.push(row); return row; },
            updateMany: async ({ where, data }: any) => { const hit = rows.filter((r) => matches(r, where)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length }; },
            findFirst: async ({ where }: any) => { const row = rows.find((r) => matches(r, where)); return row ? { expiresAt: row.expiresAt, trip: { ...trip, user: { email: 'owner@test' } } } : null; },
        },
    };
    return { rows, db: db as unknown as ShareDb & ShareReadDb };
}

const anyone = () => true;

async function made(db: ShareDb, choice = '7d') {
    const result = await createShare(db, 't1', 'owner', choice, NOW);
    assert.ok(result.ok);
    return result;
}

test('tokens are long, random and stored only as a hash', async () => {
    const { db, rows } = fakeDb();
    const { token } = await made(db);
    assert.ok(isTokenShape(token) && token !== newToken());
    assert.equal(rows[0].tokenHash, hashToken(token));
    assert.ok(!JSON.stringify(rows).includes(token));
});

test('a link works until it expires or is revoked', async () => {
    const { db, rows } = fakeDb();
    const { token } = await made(db, '24h');
    assert.ok(await readSharedTrip(db, token, anyone, NOW));
    assert.equal(await readSharedTrip(db, token, anyone, new Date(NOW.getTime() + 25 * HOUR)), null, 'expired');
    assert.ok((await revokeShare(db, 't1', 'owner', rows[0].id, NOW)).ok);
    assert.equal(await readSharedTrip(db, token, anyone, NOW), null, 'revoked');
    const revived = await setShareExpiry(db, 't1', 'owner', rows[0].id, '30d', NOW);
    assert.equal(revived.ok, false, 'a revoked link cannot be revived');
});

test('wrong, malformed and hashed tokens open nothing', async () => {
    const { db, rows } = fakeDb();
    await made(db);
    for (const guess of [newToken(), rows[0].tokenHash, '', 'x', undefined, '../../etc', `${newToken()}a`]) {
        assert.equal(await readSharedTrip(db, guess, anyone, NOW), null);
    }
});

test('nobody but the owner can list, create, change or revoke', async () => {
    const { db, rows } = fakeDb();
    await made(db);
    for (const user of ['intruder', '']) {
        const results = [
            await listShares(db, 't1', user, NOW),
            await createShare(db, 't1', user, '7d', NOW),
            await setShareExpiry(db, 't1', user, rows[0].id, '30d', NOW),
            await revokeShare(db, 't1', user, rows[0].id, NOW),
        ];
        for (const r of results) assert.ok(!r.ok && r.status === 404);
    }
    assert.equal(rows.length, 1);
    assert.equal(rows[0].revokedAt, null);
    const otherTrip = await revokeShare(db, 't2', 'owner', rows[0].id, NOW);
    assert.equal(otherTrip.ok, false, 'a link id from one trip does not work on another');
});

test('expiry choices, the link limit and bad input', async () => {
    const arrivals = trip.segments.map((s) => s.scheduledArrivalUtc);
    assert.equal(expiryDate('24h', arrivals, NOW).getTime() - NOW.getTime(), 24 * HOUR);
    assert.equal(expiryDate('trip', arrivals, NOW).toISOString(), '2027-01-06T08:00:00.000Z');
    assert.equal(expiryDate('trip', [null], NOW).getTime() - NOW.getTime(), 7 * 24 * HOUR);
    assert.equal(expiryDate('trip', [new Date('2026-01-01')], NOW).getTime() - NOW.getTime(), 7 * 24 * HOUR);
    const { db } = fakeDb();
    const bad = await createShare(db, 't1', 'owner', 'forever', NOW);
    assert.ok(!bad.ok && bad.status === 400);
    for (let i = 0; i < MAX_ACTIVE_LINKS; i++) await made(db);
    const extra = await createShare(db, 't1', 'owner', '7d', NOW);
    assert.ok(!extra.ok && extra.status === 409);
});

test('the shared view lists only itinerary fields', () => {
    // A record carrying private data must not leak any of it.
    const private_ = { pnr: 'ABC123', subscriberEmail: 'a@b.c', userId: 'owner', routeLabel: 'Mum visits', originalPrice: 999, passengers: [{ name: 'Jane' }] };
    const dirty = { ...trip, ...private_, segments: trip.segments.map((s) => ({ ...s, id: 'seg-secret', tripId: 't1', userSeat: '12A', cabinClass: 'ECONOMY' })) };
    const flights = toSharedFlights(dirty, () => ({ name: 'Airport', city: 'City' }), (c) => c);
    assert.deepEqual(Object.keys(flights[0]).sort(), [
        'airline', 'arrival', 'arrivalGate', 'arrivalTerminal', 'checkedAt', 'connectionMinutes', 'date', 'delayMinutes',
        'departure', 'departureGate', 'departureTerminal', 'flight', 'from', 'status', 'to',
    ]);
    assert.doesNotMatch(JSON.stringify(flights), /ABC123|a@b\.c|Mum|Jane|12A|seg-secret|owner|999|ECONOMY/);
    assert.equal(flights[0].status, 'DELAYED');
    assert.equal(flights[1].status, 'NOT_VERIFIED', 'no invented status for an unchecked flight');
    assert.equal(flights[1].connectionMinutes, 150);
});

test('share pages are kept out of analytics and search engines', () => {
    for (const path of ['/share', '/en/share', '/tr/share', '/de/share']) assert.equal(isSecretUrlPath(path), true, path);
    assert.equal(isSecretUrlPath('/shared-things'), false);
    assert.match(readFileSync('app/[locale]/layout.tsx', 'utf8'), /indexOf\('\/share'\) === -1/);
    assert.match(readFileSync('next.config.mjs', 'utf8'), /X-Robots-Tag/);
    assert.match(readFileSync('app/[locale]/share/page.tsx', 'utf8'), /index: false[\s\S]*no-referrer/);
    assert.doesNotMatch(readFileSync('app/sitemap.ts', 'utf8'), /share\//);
});

test('on live data only internal testers can share, and their removal closes the link', async () => {
    const live = { NODE_ENV: 'production', VERCEL_ENV: 'production', AERODATABOX_API_KEY: 'x', INTERNAL_MONITORING_EMAILS: 'owner@test' };
    assert.equal(isSharingOpenTo('owner@test', live), true);
    assert.equal(isSharingOpenTo('someone@test', live), false);
    assert.equal(isSharingOpenTo(null, live), false);
    assert.equal(isSharingOpenTo('someone@test', { ...live, FLIGHT_MONITORING_PUBLIC: 'true' }), false, 'opening monitoring does not open sharing');
    assert.equal(isSharingOpenTo('someone@test', { ...live, TRIP_SHARING_PUBLIC: 'true' }), true);
    const { db } = fakeDb();
    const { token } = await made(db);
    assert.equal(await readSharedTrip(db, token, () => false, NOW), null);
});

test('the token travels only in the fragment and the request body', () => {
    const owner = readFileSync('components/guardian/ShareTrip.tsx', 'utf8');
    assert.match(owner, /\/share#\$\{data\.token\}/);
    const visitor = readFileSync('components/sharing/SharedItinerary.tsx', 'utf8');
    assert.match(visitor, /fetch\('\/api\/share', \{\s+method: 'POST'/);
    assert.match(visitor, /body: JSON\.stringify\(\{ token: window\.location\.hash/);
    assert.match(readFileSync('app/api/share/route.ts', 'utf8'), /private, no-store/);
});
