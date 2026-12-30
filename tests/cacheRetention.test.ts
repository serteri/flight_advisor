import test from 'node:test';
import assert from 'node:assert/strict';
import { getCacheRetentionDays, purgeLookupCache, type CacheRetentionDeps } from '../lib/flightData/cacheRetention';

const NOW = new Date('2026-12-30T00:00:00Z');

function deps(deleted: string[][]): CacheRetentionDeps {
    return {
        findOlderThan: async () => [
            { id: 'old', flightNumber: 'QF1', flightDate: '2026-10-01' },
            { id: 'live', flightNumber: 'TK55', flightDate: '2027-01-05' },
        ],
        findLiveTripKeys: async () => [{ flightNumber: 'tk 55', flightDate: '2027-01-05' }],
        deleteRows: async (ids) => { deleted.push(ids); return ids.length; },
    };
}

test('nothing is deleted unless retention is configured', async () => {
    const deleted: string[][] = [];
    for (const value of [undefined, '', '0', 'seven', '-3']) {
        assert.deepEqual(await purgeLookupCache(NOW, deps(deleted), { LOOKUP_CACHE_RETENTION_DAYS: value }), { enabled: false, deleted: 0 });
    }
    assert.equal(deleted.length, 0);
    assert.equal(getCacheRetentionDays({ LOOKUP_CACHE_RETENTION_DAYS: '7' }), 7);
});

test('old rows are deleted, except those a monitored trip still uses', async () => {
    const deleted: string[][] = [];
    const result = await purgeLookupCache(NOW, deps(deleted), { LOOKUP_CACHE_RETENTION_DAYS: '7' });
    assert.deepEqual(result, { enabled: true, deleted: 1 });
    assert.deepEqual(deleted, [['old']]);
});
