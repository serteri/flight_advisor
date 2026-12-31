import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastSuccessfulCheck, scheduleState } from '@/lib/guardian/tripPresentation';

const at = new Date('2026-12-01T00:00:00Z');
const attempted = { status: 'COMPLETED', lastCheckedAt: at, snapshot: { dataQuality: 'UNKNOWN' } };
const verified = { status: 'COMPLETED', lastCheckedAt: at, snapshot: { dataQuality: 'HIGH' } };

test('an unverified attempt is never a successful check', () => {
    assert.equal(lastSuccessfulCheck(attempted), null);
    assert.equal(lastSuccessfulCheck(verified)!.getTime(), at.getTime());
});

test('an ended trip is not described as waiting for a check', () => {
    assert.equal(scheduleState(attempted, false, true), 'NOT_COMPARED');
    assert.equal(scheduleState(attempted, false), 'WAITING');
    assert.equal(scheduleState(verified, false, true), 'NO_CHANGE');
});
