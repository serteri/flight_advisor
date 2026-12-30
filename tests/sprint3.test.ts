import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../messages/en.json';
import tr from '../messages/tr.json';
import de from '../messages/de.json';
import { legView, monitoringState } from '../lib/guardian/tripPresentation';
import { decideNotification, renderEmailText } from '../lib/guardian/notificationPolicy';
import { eventText } from '../lib/guardian/eventText';
import { localeFromUrl, toAppLocale } from '../lib/i18n/appLocale';

const NOW = new Date('2026-12-30T12:00:00Z');
test('monitoring states never promise checks that will not run', () => {
    assert.equal(monitoringState('ACTIVE', false, true), 'SCHEDULED');
    assert.equal(monitoringState('ACTIVE', true, true), 'ACTIVE');
    assert.equal(monitoringState('ACTIVE', true, false), 'UNAVAILABLE');
    assert.equal(monitoringState('PENDING_VERIFICATION', false, true), 'PAUSED');
    assert.equal(monitoringState('COMPLETED', false, false), 'COMPLETED');
    assert.equal(monitoringState('FLIGHT_NOT_FOUND', false, false), 'UNAVAILABLE');
});

test('each flight of a trip reports its own status, last check and next check', () => {
    const trip = { status: 'ACTIVE', lastCheckedAt: '2026-12-30T08:00:00Z', snapshot: { status: 'DELAYED', delayMinutes: 40, dataQuality: 'HIGH' } };
    const checks = [
        { kind: 'DEP', runAt: '2026-12-30T15:00:00Z', status: 'SCHEDULED', segmentId: null },
        { kind: 'DEP', runAt: '2026-12-31T15:00:00Z', status: 'SCHEDULED', segmentId: 'b' },
    ];
    const first = legView(trip, { id: 'a' }, 0, checks, NOW);
    const second = legView(trip, { id: 'b' }, 1, checks, NOW);
    assert.equal(first.flight, 'DELAYED');
    assert.equal(first.monitoring, 'ACTIVE');
    assert.equal(first.next?.runAt.toISOString(), '2026-12-30T15:00:00.000Z');
    assert.equal(second.flight, 'NOT_VERIFIED');
    assert.equal(second.monitoring, 'SCHEDULED');
    assert.equal(second.lastSuccessful, null);
    assert.equal(second.next?.runAt.toISOString(), '2026-12-31T15:00:00.000Z');
    // Landed with nothing left to run: finished, not broken.
    assert.equal(legView(trip, { id: 'c', scheduledArrivalUtc: '2026-12-29T00:00:00Z' }, 2, checks, NOW).monitoring, 'COMPLETED');
});

const delayEvent = { type: 'DELAY', previous: '0min', current: { delayMinutes: 90, airlineCode: 'QF', flightNumber: '549', origin: 'BNE', destination: 'SYD' } };

test('alert emails are written in the saved language', () => {
    for (const [locale, subject, heading] of [['tr', 'QF549 90 dakika gecikmeli', 'Ne yapmalısınız'], ['de', 'QF549 hat 90 Minuten Verspätung', 'Was Sie tun sollten']] as const) {
        const decision = decideNotification(delayEvent, null, locale);
        assert.ok(decision.notify);
        assert.equal(decision.subject, subject);
        const text = renderEmailText(decision, 'https://example.test/trip');
        assert.ok(text.includes(heading), text);
        assert.doesNotMatch(text, /What to do|What changed|minutes late/);
    }
    const english = decideNotification(delayEvent, null);
    assert.ok(english.notify && english.subject === 'QF549 delayed by 90 minutes');
});

test('stored English events are re-worded from their facts for other languages', () => {
    const event = { eventType: 'DELAY_DETECTED', title: 'Delay', message: 'English text', detectedAt: NOW, payload: { current: delayEvent.current, previous: '0min' } };
    const flight = { flightNumber: 'QF549', airlineCode: 'QF', origin: 'BNE', destination: 'SYD' };
    assert.equal(eventText(event, 'en', flight).message, 'English text');
    assert.doesNotMatch(eventText(event, 'de', flight).message, /English/);
    assert.equal(eventText({ ...event, eventType: 'MONITORING_RECOVERED', payload: {} }, 'tr', flight).title, 'İzleme normale döndü');
});

test('locale helpers', () => {
    assert.equal(toAppLocale('fr'), 'en');
    assert.equal(localeFromUrl('https://www.flightagent.io/tr/dashboard'), 'tr');
    assert.equal(localeFromUrl('https://www.flightagent.io/dashboard'), null);
    assert.equal(localeFromUrl('https://www.flightagent.io/terms'), null);
});

test('every message key exists in all three languages', () => {
    const keys = (value: unknown, prefix = ''): string[] => value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, child]) => keys(child, `${prefix}${key}.`))
        : [prefix.slice(0, -1)];
    const base = keys(en).sort();
    for (const [name, messages] of [['tr', tr], ['de', de]] as const) {
        const other = new Set(keys(messages));
        assert.deepEqual(base.filter((key) => !other.has(key)), [], `missing in ${name}`);
    }
});
