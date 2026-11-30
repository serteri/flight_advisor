import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { reserveAnonymousLookup, type CapStore } from '@/lib/flightData/anonLookupCap';
import { runFormLookup, type FormLookupDeps } from '@/lib/flightData/formLookup';

function memoryStore() {
    const used = new Map<string, number>();
    const store: CapStore = {
        takeSlot: async (provider, period, limit) => {
            const key = `${provider}|${period}`;
            const count = used.get(key) ?? 0;
            if (count >= limit) return false;
            used.set(key, count + 1);
            return true;
        },
    };
    return { store, used };
}

const env = { ANON_LOOKUP_DAILY_LIMIT: '2', ANON_LOOKUP_MONTHLY_CAP: '3' };
const day = (d: number) => new Date(Date.UTC(2026, 10, d, 12));

test('daily cap stops further calls; monthly cap holds across days; a refused day spends no month', async () => {
    const { store, used } = memoryStore();
    assert.equal(await reserveAnonymousLookup(store, day(1), env), true);
    assert.equal(await reserveAnonymousLookup(store, day(1), env), true);
    assert.equal(await reserveAnonymousLookup(store, day(1), env), false);
    assert.equal(used.get('ANON_LOOKUP_MONTH|2026-11'), 2);
    assert.equal(await reserveAnonymousLookup(store, day(2), env), true);
    assert.equal(await reserveAnonymousLookup(store, day(2), env), false);
    assert.equal(await reserveAnonymousLookup(store, day(3), env), false);
});

test('zero disables; an unreadable value falls back to the default', async () => {
    assert.equal(await reserveAnonymousLookup(memoryStore().store, day(1), { ANON_LOOKUP_DAILY_LIMIT: '0' }), false);
    assert.equal(await reserveAnonymousLookup(memoryStore().store, day(1), { ANON_LOOKUP_DAILY_LIMIT: 'lots' }), true);
});

function deps(reserve: FormLookupDeps['reserveAnonymousLookup']) {
    let calls = 0;
    const d: FormLookupDeps = {
        countRecentAttempts: async () => 0,
        recordAttempt: async () => {},
        getCache: async () => null,
        putCache: async () => {},
        lookupLegs: async () => { calls++; return { ok: false, code: 'NOT_FOUND', message: 'none' }; },
        reserveAnonymousLookup: reserve,
    };
    return { d, calls: () => calls };
}
const input = { flightNumber: 'XX1000', date: '2026-12-01', ipHash: null, now: day(1) };

test('over the cap, or with the counter broken, an anonymous lookup never reaches the provider', async () => {
    for (const reserve of [async () => false, async () => { throw new Error('db down'); }]) {
        const { d, calls } = deps(reserve);
        const result = await runFormLookup(input, d);
        assert.ok(result.status === 'ANON_LIMIT_REACHED' || result.status === 'SKIPPED');
        assert.equal(calls(), 0);
    }
    assert.deepEqual(await runFormLookup(input, deps(async () => false).d), { status: 'ANON_LIMIT_REACHED' });
});

test('the default daily limit is 30', async () => {
    const { store } = memoryStore();
    for (let i = 0; i < 30; i++) assert.equal(await reserveAnonymousLookup(store, day(1), {}), true);
    assert.equal(await reserveAnonymousLookup(store, day(1), {}), false);
});

test('cached answers are served even when the cap is used up', async () => {
    const { d, calls } = deps(async () => false);
    d.getCache = async () => ({ outcome: 'FOUND', options: [], fetchedAt: day(1) });
    assert.equal((await runFormLookup(input, d)).status, 'FOUND');
    assert.equal(calls(), 0);
});

test('the route answers 429 when the cap is reached', () => {
    assert.match(readFileSync('app/api/flights/lookup/route.ts', 'utf8'), /ANON_LIMIT_REACHED[\s\S]{0,300}status: 429/);
});

test('signed-in lookups are not held to the anonymous cap', async () => {
    const { d, calls } = deps(async () => false);
    await runFormLookup({ ...input, anonymous: false }, d);
    assert.equal(calls(), 1);
});
