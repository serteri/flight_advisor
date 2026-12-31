import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { flushPendingConversions, trackConversion } from '@/lib/analytics/conversions';

let choice: string | null;
let sent: unknown[][];
let cookie: string;

(globalThis as any).window = { gtag: (...args: unknown[]) => sent.push(args) };
(globalThis as any).localStorage = { getItem: () => choice };
(globalThis as any).document = {
    get cookie() { return cookie; },
    set cookie(value: string) { if (value.includes('Max-Age=0')) cookie = ''; },
};

beforeEach(() => {
    choice = 'granted';
    sent = [];
    cookie = 'other=1; fa_events=sign_up.trip_confirmed.not_an_event';
});

test('nothing is sent before consent, and nothing after a refusal', () => {
    for (const value of [null, 'denied']) {
        choice = value;
        trackConversion('trip_added', { source: 'home' });
    }
    assert.deepEqual(sent, []);
});

test('an accepted visitor’s events are sent with only the listed parameters', () => {
    trackConversion('flight_lookup', { result: 'found', source: 'home' });
    assert.deepEqual(sent, [['event', 'flight_lookup', { result: 'found', source: 'home' }]]);
});

test('server events wait for the choice, send once and ignore unknown names', () => {
    choice = null;
    flushPendingConversions();
    assert.match(cookie, /fa_events/);
    choice = 'granted';
    flushPendingConversions();
    flushPendingConversions();
    assert.deepEqual(sent.map((args) => args[1]), ['sign_up', 'trip_confirmed']);
});

test('a refusal drops queued events', () => {
    choice = 'denied';
    flushPendingConversions();
    assert.deepEqual(sent, []);
    assert.equal(cookie, '');
});
