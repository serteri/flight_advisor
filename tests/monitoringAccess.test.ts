import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMonitoringOpenTo, isMonitoringPublic } from '@/lib/flightData/monitoringAccess';
import { classifyLookupResponse, classifySaveResponse } from '@/lib/guardian/addTripErrors';
import { withLegalFooter } from '@/lib/email/legalFooter';
import { getCacheRetentionDays } from '@/lib/flightData/cacheRetention';
import { readFileSync } from 'node:fs';

const prod = { VERCEL_ENV: 'production', ADMIN_EMAIL: 'owner@example.com', INTERNAL_MONITORING_EMAILS: 'a@example.com, B@example.com' };

test('production is internal-only unless explicitly opened', () => {
    assert.equal(isMonitoringPublic(prod), false);
    assert.equal(isMonitoringPublic({ ...prod, FLIGHT_MONITORING_PUBLIC: 'true' }), true);
    for (const email of ['owner@example.com', 'a@example.com', 'b@EXAMPLE.com']) assert.equal(isMonitoringOpenTo(email, prod), true, email);
    for (const email of ['visitor@example.com', '', null]) assert.equal(isMonitoringOpenTo(email, prod), false);
    assert.equal(isMonitoringOpenTo('owner@example.com', { VERCEL_ENV: 'production' }), false);
});

test('mock environments stay open', () => {
    assert.equal(isMonitoringPublic({}), true);
    assert.equal(isMonitoringPublic({ AERODATABOX_FORCE_LIVE: 'true' }), false);
});

test('every route that starts a provider lookup checks access', () => {
    for (const route of ['trips/track', 'trips/monitor', 'flights/lookup', 'flights/inspect', 'ops/flights', 'ops/flights/[id]/refresh', 'trips/[id]/segments']) {
        assert.match(readFileSync(`app/api/${route}/route.ts`, 'utf8'), /return monitoringClosedResponse\(\)/, route);
    }
});

test('an email link cannot start monitoring for a non-tester', () => {
    const source = readFileSync('lib/guardian/tripConfirmation.ts', 'utf8');
    assert.ok(source.indexOf('isMonitoringOpenTo(owner?.email)') < source.indexOf('initializeTripMonitoring(id'));
});

test('the dashboard dialog names the closed state', () => {
    const body = { code: 'MONITORING_CLOSED' };
    assert.deepEqual(classifyLookupResponse(403, body), { kind: 'ERROR', code: 'MONITORING_CLOSED' });
    assert.deepEqual(classifySaveResponse(403, body), { kind: 'ERROR', code: 'MONITORING_CLOSED' });
});

test('emails credit the data source with a link', () => {
    const out = withLegalFooter({ html: '<body></body>', text: 'x' });
    assert.match(out.html!, /href="https:\/\/aerodatabox\.com\/"/);
    assert.match(out.text!, /aerodatabox\.com/);
    assert.doesNotMatch(readFileSync('components/FlightDataAttribution.tsx', 'utf8'), /rel="[^"]*noreferrer/);
});

test('lookup cache retention never exceeds the plan limit', () => {
    assert.equal(getCacheRetentionDays({ LOOKUP_CACHE_RETENTION_DAYS: '30' }), 7);
    assert.equal(getCacheRetentionDays({ LOOKUP_CACHE_RETENTION_DAYS: '3' }), 3);
    assert.equal(getCacheRetentionDays({}), null);
});
