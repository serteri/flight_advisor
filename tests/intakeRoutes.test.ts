import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { ensureActiveTripsScheduled } from '@/lib/guardian/ensureScheduled';

const RETIRED = [
    'app/api/inspector/book-and-track/route.ts',
    'app/api/trips/inbox-parse-track/route.ts',
    'app/api/webhooks/email-ingest/route.ts',
    'app/api/notifications/email-ingest/route.ts',
];

const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name).replace(/\\/g, '/');
        return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(path) ? [path] : [];
    });

test('retired intake routes answer 410 and touch nothing', async () => {
    for (const file of RETIRED) {
        const source = readFileSync(file, 'utf8');
        assert.match(source, /retiredRoute\(/, file);
        assert.doesNotMatch(source, /prisma|CRON_SECRET|EMAIL_INGEST|request\.json/, file);
    }
    const { POST } = await import('@/app/api/webhooks/email-ingest/route');
    assert.equal((await POST()).status, 410);
    assert.equal(existsSync('services/guardian/inboxAutoTrack.ts'), false);
});

test('only the two supported intake routes create monitored trips', () => {
    const creators = ['app', 'lib', 'services', 'components', 'workers']
        .filter((dir) => existsSync(dir))
        .flatMap(sources)
        .filter((file) => /monitoredTrip\.(create|createMany|upsert)\(/.test(readFileSync(file, 'utf8')));
    assert.deepEqual(creators.sort(), ['app/api/trips/monitor/route.ts', 'app/api/trips/track/route.ts']);
});

test('a trip is removed when scheduling it fails right after creation', () => {
    const monitor = readFileSync('app/api/trips/monitor/route.ts', 'utf8');
    assert.match(monitor, /await initializeTripMonitoring\(trip\.id\);\s*\} catch[\s\S]*monitoredTrip\.delete\(/);
});

test('the daily run repairs unscheduled trips and one failure does not stop the rest', async () => {
    const done: string[] = [];
    const result = await ensureActiveTripsScheduled(new Date('2026-12-29T00:00:00Z'), {
        findUnscheduled: async (after) => {
            assert.equal(after.toISOString(), '2026-12-27T00:00:00.000Z');
            return ['a', 'b', 'taken'].map((id) => ({ id, updatedAt: after }));
        },
        claim: async ({ id }) => id !== 'taken',
        initialize: async (id) => {
            if (id === 'a') throw new Error('provider down');
            done.push(id);
        },
    });
    assert.deepEqual(result, { found: 3, repaired: 1 });
    assert.deepEqual(done, ['b']);
    assert.match(readFileSync('app/api/guardian/publish-due/route.ts', 'utf8'), /ensureActiveTripsScheduled\(\)/);
});
