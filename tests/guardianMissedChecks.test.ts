import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { planCheckpoints } from '@/lib/guardian/checkpoints';
import { neverCheckedAndNonePlanned } from '@/lib/guardian/tripPresentation';

const active = { status: 'ACTIVE', lastCheckedAt: null };
const rows = (now: string) => planCheckpoints(
    { departureUtc: new Date('2026-11-29T22:55:00Z'), arrivalUtc: new Date('2026-11-30T03:20:00Z'), approximate: false },
    new Date(now),
).map((check) => ({ ...check, status: 'SCHEDULED' }));

test('a trip added after its last checkpoint has nothing planned', () => {
    assert.equal(neverCheckedAndNonePlanned(active, rows('2026-11-30T09:00:00Z')), true);
});

test('a trip with a check still ahead is not flagged', () => {
    assert.equal(neverCheckedAndNonePlanned(active, rows('2026-11-30T05:00:00Z')), false);
});

test('failed publishes count as nothing planned', () => {
    assert.equal(neverCheckedAndNonePlanned(active, [{ kind: 'DEP', runAt: new Date(), status: 'FAILED' }]), true);
});

test('checked, inactive or not-loaded trips are not flagged', () => {
    assert.equal(neverCheckedAndNonePlanned({ ...active, lastCheckedAt: new Date() }, []), false);
    assert.equal(neverCheckedAndNonePlanned({ ...active, status: 'PENDING_VERIFICATION' }, []), false);
    assert.equal(neverCheckedAndNonePlanned(active, undefined), false);
});

test('copy exists in every language and does not claim monitoring', () => {
    const keys = ['action', 'description', 'guardianStatus', 'nextCheck', 'schedule', 'scheduleDesc'];
    for (const locale of ['en', 'de', 'tr']) {
        const messages = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8').replace(/^﻿/, ''));
        assert.deepEqual(Object.keys(messages.GuardianV2.noChecks).sort(), keys);
    }
});
