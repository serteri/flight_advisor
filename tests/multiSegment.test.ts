import test from 'node:test';
import assert from 'node:assert/strict';
import { journeyAt, newLegProblem, onwardConnectionNote, outboundJourney, type LegTimes } from '../lib/guardian/segments';
import { decideQuotaRetry, MAX_QUOTA_RETRIES } from '../lib/guardian/quotaRetry';
import { decideNotification, isCategoryEnabled, renderEmailText } from '../lib/guardian/notificationPolicy';
import { compensationInputFromTrip } from '../lib/compensation/tripCompensation';

const leg = (origin: string, destination: string, dep: string, arr: string): LegTimes => ({
    origin, destination, departureDate: new Date(dep.slice(0, 10)),
    scheduledDepartureUtc: new Date(dep), scheduledArrivalUtc: new Date(arr),
});
const out1 = leg('BNE', 'SIN', '2027-02-01T00:00:00Z', '2027-02-01T08:00:00Z');
const out2 = leg('SIN', 'LHR', '2027-02-01T11:00:00Z', '2027-02-02T00:00:00Z');
const back = leg('LHR', 'BNE', '2027-02-15T10:00:00Z', '2027-02-16T08:00:00Z');

test('connections form one journey; a return is a separate one', () => {
    const trip = [out1, out2, back];
    assert.deepEqual(journeyAt(trip, 0), [out1, out2]);
    assert.deepEqual(journeyAt(trip, 1), [out1, out2]);
    assert.deepEqual(journeyAt(trip, 2), [back]);
    assert.deepEqual(outboundJourney(trip), [out1, out2]);
});

test('legs are added in travel order, up to four', () => {
    assert.equal(newLegProblem([out1], out2), null);
    assert.equal(newLegProblem([out2], out1), 'OUT_OF_ORDER');
    assert.equal(newLegProblem([out1, out2, back, back], back), 'TOO_MANY_LEGS');
    assert.equal(newLegProblem([{ ...out1, scheduledArrivalUtc: null }], out2), 'UNVERIFIED_EXISTING_LEG');
});

test('a late first flight warns about the connection', () => {
    const next = { flightNumber: 'QF1', scheduledDepartureUtc: out2.scheduledDepartureUtc };
    assert.equal(onwardConnectionNote({ estimatedArrivalUtc: '2027-02-01T08:30:00Z', cancelled: false, next }), null);
    assert.match(onwardConnectionNote({ estimatedArrivalUtc: '2027-02-01T10:30:00Z', cancelled: false, next })!, /about 30 minutes/);
    assert.match(onwardConnectionNote({ estimatedArrivalUtc: '2027-02-01T12:00:00Z', cancelled: false, next })!, /rebooking/);
    assert.match(onwardConnectionNote({ estimatedArrivalUtc: null, cancelled: true, next })!, /connecting flight QF1/);
    assert.equal(onwardConnectionNote({ estimatedArrivalUtc: null, cancelled: true, next: null }), null);
});

test('a connecting trip leaves the final-destination delay unknown', () => {
    const segments = [out1, out2].map((l) => ({ ...l, airlineCode: 'QF' }));
    const input = compensationInputFromTrip({ segments, snapshot: { status: 'DELAYED', delayMinutes: 200 } });
    assert.equal(input?.finalDestinationIata, 'LHR');
    assert.equal(input?.arrivalDelayMinutes, null);
});

test('quota block: skip when a later check covers it, otherwise retry a bounded number of times', () => {
    const now = new Date('2027-02-01T00:00:00Z');
    const base = { now, monitoringEndsAt: new Date('2027-02-03T00:00:00Z'), exhausted: false, laterCheckPending: false, retriesSoFar: 0 };
    assert.equal(decideQuotaRetry({ ...base, laterCheckPending: true }).action, 'SKIP');
    assert.equal(decideQuotaRetry({ ...base, laterCheckPending: true, exhausted: true }).action, 'RETRY');
    assert.equal(decideQuotaRetry(base).action, 'RETRY');
    assert.equal(decideQuotaRetry({ ...base, retriesSoFar: MAX_QUOTA_RETRIES }).action, 'GIVE_UP');
    assert.equal(decideQuotaRetry({ ...base, monitoringEndsAt: new Date('2027-02-01T01:00:00Z') }).action, 'GIVE_UP');
});

test('disruption alerts off also stops cancellations unless critical alerts are on', () => {
    assert.equal(isCategoryEnabled('DISRUPTION', { disruptionAlerts: false }, { cancellation: true }), false);
    assert.equal(isCategoryEnabled('DISRUPTION', { disruptionAlerts: false, criticalAlerts: true }, { cancellation: true }), true);
    assert.equal(isCategoryEnabled('DISRUPTION', { disruptionAlerts: false, criticalAlerts: true }), false, 'delays stay off');
});

test('a cancellation email says when it was due, the connection impact, and that checks stopped', () => {
    const decision = decideNotification({
        type: 'CANCELLED',
        current: { airlineCode: 'QF', flightNumber: '51', origin: 'BNE', destination: 'SIN', scheduledDate: '2027-02-01', scheduledLocal: '10:00', onwardNote: 'This affects your connecting flight QF1.' },
    });
    assert.ok(decision.notify);
    const text = renderEmailText(decision, 'https://example.test/trip');
    assert.match(text, /QF51/);
    assert.match(text, /Scheduled to depart 2027-02-01 10:00/);
    assert.match(text, /connecting flight QF1/);
    assert.match(text, /stopped checking this cancelled flight/);
    assert.match(text, /https:\/\/example\.test\/trip/);
});
