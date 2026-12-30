import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectScheduleChange, scheduleEventPayload, type ScheduleChangeInput } from '../lib/guardian/scheduleChange';
import {
    PREFERENCE_SUPPRESSED_REASON,
    decideNotification,
    isCategoryEnabled,
    renderEmailText,
    type NotificationDecision,
} from '../lib/guardian/notificationPolicy';
import { compareAirportField } from '../lib/guardian/airportFields';
import { lastToldShifts, scheduleHistoryFromEvents } from '../lib/guardian/scheduleHistory';
import { actualArrivalUtc, actualDepartureUtc, arrivalDelayMinutes, bestArrivalEstimateUtc, parseAeroDataBoxResponse, type NormalizedFlight } from '../lib/flightData/aerodatabox';

const read = (p: string) => readFileSync(p, 'utf8');
const ctx = { origin: 'BNE', destination: 'SYD', airlineCode: 'QF', flightNumber: '549' };
const URL_ = 'https://www.flightagent.io/dashboard/guardian/t';

// 18:15 / 20:50 Brisbane-Sydney local (UTC+10 in October for both fixtures' purpose).
const at = (local: string) => new Date(`2026-10-15T${local}:00+10:00`);
const ORIGINAL = { departureUtc: at('18:15'), arrivalUtc: at('20:50') };
const input = (previousDep: string, currentDep: string, over: Partial<ScheduleChangeInput> = {}): ScheduleChangeInput => ({
    previous: { departureUtc: at(previousDep), arrivalUtc: ORIGINAL.arrivalUtc, origin: 'BNE', destination: 'SYD' },
    current: { departureUtc: at(currentDep), arrivalUtc: ORIGINAL.arrivalUtc, origin: 'BNE', destination: 'SYD' },
    original: ORIGINAL,
    originTimeZone: 'Australia/Brisbane',
    destinationTimeZone: 'Australia/Brisbane',
    ...over,
});
const eventFrom = (result: ReturnType<typeof detectScheduleChange>) =>
    ({ type: 'SCHEDULE_CHANGE', current: { ...scheduleEventPayload(result!), ...ctx } });
// `told` = the departure time the user was last told about (default: the original).
const toldAt = (local: string) => ({ departure: (at(local).getTime() - ORIGINAL.departureUtc.getTime()) / 60000 });
const decide = (previousDep: string, currentDep: string, told = '18:15') => {
    const result = detectScheduleChange(input(previousDep, currentDep, { told: toldAt(told) }));
    return result ? decideNotification(eventFrom(result)) : null;
};
const must = (d: NotificationDecision | null) => {
    assert.ok(d && d.notify, 'expected a notification');
    return d as Extract<NotificationDecision, { notify: true }>;
};

test('verified departure and arrival schedule changes are detected separately', () => {
    const dep = detectScheduleChange(input('18:15', '19:00'));
    assert.equal(dep?.departure?.shiftMinutes, 45);
    assert.equal(dep?.arrival, null);
    const arr = detectScheduleChange({ ...input('18:15', '18:15'), current: { departureUtc: at('18:15'), arrivalUtc: at('21:40'), origin: 'BNE', destination: 'SYD' } });
    assert.equal(arr?.primary?.part, 'arrival');
    assert.equal(arr?.arrival?.shiftMinutes, 50);
});

test('unverified sides are never compared', () => {
    const unknownPrevious = detectScheduleChange({ ...input('18:15', '19:30'), previous: { departureUtc: null, arrivalUtc: null, origin: 'UNK', destination: 'UNK' } });
    assert.equal(unknownPrevious, null);
});

test('materiality: <30 silent, 30+ IMPORTANT, 180+ CRITICAL', () => {
    const small = decide('18:15', '18:35');
    assert.equal(small?.notify, false);
    assert.equal(must(decide('18:15', '18:50')).severity, 'IMPORTANT');
    assert.equal(must(decide('18:15', '21:30')).severity, 'CRITICAL');
});

test('airport change and date change are CRITICAL', () => {
    const airport = detectScheduleChange({ ...input('18:15', '18:15'), current: { ...ORIGINAL, origin: 'OOL', destination: 'SYD' } });
    const a = must(decideNotification(eventFrom(airport)));
    assert.equal(a.severity, 'CRITICAL');
    assert.match(a.whatChanged, /Departure airport changed from BNE to OOL/);
    const nextDay = detectScheduleChange({ ...input('18:15', '18:15'), current: { departureUtc: new Date(at('18:15').getTime() + 86_400_000), arrivalUtc: new Date(at('20:50').getTime() + 86_400_000), origin: 'BNE', destination: 'SYD' } });
    assert.equal(nextDay?.dateChanged, true);
    assert.equal(must(decideNotification(eventFrom(nextDay))).severity, 'CRITICAL');
});

test('noise control sequence: only material changes email', () => {
    assert.equal(decide('18:15', '18:20'), null);                     // not even recorded
    assert.equal(decide('18:20', '18:25'), null);
    assert.equal(must(decide('18:25', '18:50')).severity, 'IMPORTANT'); // total +35 crosses 30
    assert.equal(decide('18:50', '18:52', '18:50'), null);
    assert.equal(must(decide('18:52', '20:30', '18:50')).severity, 'IMPORTANT'); // total +135
    assert.equal(must(decide('20:30', '21:30', '20:30')).severity, 'CRITICAL'); // total +195
});

test('slow drift that becomes material is still reported once', () => {
    assert.equal(decide('18:35', '18:40'), null);
    assert.equal(must(decide('18:40', '18:46')).severity, 'IMPORTANT'); // +6 step, total crosses +30
    assert.equal(decide('18:46', '18:50', '18:46'), null);
    // told 18:50, then small steps that add up to 15+ are recorded and reported
    assert.equal(decide('18:52', '18:58', '18:50'), null);
    assert.equal(must(decide('18:58', '19:05', '18:50')).severity, 'IMPORTANT');
});

test('repeating the same schedule produces nothing', () => {
    assert.equal(decide('19:10', '19:10', '19:10'), null);
    assert.equal(decide('19:10', '19:10', '18:45'), null);
});

test('moving back earlier than the time the user was told is news, even near the original', () => {
    const back = must(decide('19:30', '18:20', '19:30')); // total only +5, but 70 minutes earlier than told
    assert.equal(back.severity, 'IMPORTANT');
    assert.equal(back.before, '19:30');
    assert.equal(back.now, '18:20');
    assert.equal(decide('18:50', '18:40', '18:50')?.notify ?? false, false);
});

test('last told time comes only from events that actually notified', () => {
    const stored = (previousDep: string, currentDep: string, told: string, detectedAt: string) => ({
        detectedAt,
        payload: { current: scheduleEventPayload(detectScheduleChange(input(previousDep, currentDep, { told: toldAt(told) }))!) },
    });
    assert.deepEqual(lastToldShifts([]), {});
    assert.deepEqual(lastToldShifts([stored('18:15', '18:35', '18:15', '2026-10-15T01:00:00Z')]), {}); // history only
    assert.deepEqual(lastToldShifts([
        stored('18:15', '18:50', '18:15', '2026-10-15T02:00:00Z'), // notified: +35
        stored('18:50', '19:05', '18:50', '2026-10-15T03:00:00Z'), // notified: +50
    ]), { departure: 50 });
});

test('original / previous / current are preserved and shown (QF549 content)', () => {
    const result = detectScheduleChange(input('18:45', '19:10', { told: toldAt('18:45') }));
    assert.equal(result?.departure?.originalLocal, '18:15');
    assert.equal(result?.departure?.previousLocal, '18:45');
    assert.equal(result?.departure?.currentLocal, '19:10');
    assert.equal(result?.departure?.originalShiftMinutes, 55);
    // second email: previous 18:45, current 19:10, +55 from original
    const second = renderEmailText(must(decideNotification(eventFrom(result))), URL_);
    assert.match(second, /Original: 18:15/);
    assert.match(second, /Before: 18:45/);
    assert.match(second, /Now: 19:10/);
    assert.match(second, /\+55 minutes from original/);
    const first = must(decide('18:15', '19:10'));
    const text = renderEmailText(first, URL_);
    assert.equal(first.subject, 'QF549 schedule changed');
    assert.match(text, /QF549 · BNE → SYD/);
    assert.match(text, /Before: 18:15/);
    assert.match(text, /Now: 19:10/);
    assert.match(text, /\+55 minutes from original/);
    const later = detectScheduleChange(input('18:45', '19:20', { told: toldAt('18:45') }));
    const email = renderEmailText(must(decideNotification(eventFrom(later))), URL_);
    assert.match(email, /Original: 18:15/);
    assert.match(email, /Before: 18:45/);
    assert.match(email, /Now: 19:20/);
});

test('trip page history: original, previous only when it differs, current, total', () => {
    const stored = (previousDep: string, currentDep: string, detectedAt: string) => ({
        eventType: 'SCHEDULE_CHANGE', detectedAt,
        payload: { current: scheduleEventPayload(detectScheduleChange(input(previousDep, currentDep))!) },
    });
    const [two] = scheduleHistoryFromEvents([stored('18:15', '18:45', '2026-10-15T01:00:00Z')]);
    assert.equal(two.previous, null);
    const [three] = scheduleHistoryFromEvents([stored('18:15', '18:45', '2026-10-15T01:00:00Z'), stored('18:45', '19:10', '2026-10-15T04:42:00Z')]);
    assert.deepEqual([three.original, three.previous, three.current, three.totalShiftMinutes], ['18:15', '18:45', '19:10', 55]);
    assert.deepEqual(scheduleHistoryFromEvents([]), []);
});

test('original schedule is written once; actuals are persisted', () => {
    const lifecycle = read('lib/guardian/tripLifecycle.ts');
    assert.match(lifecycle, /previous\.originalDepartureUtc \? null :/);
    assert.match(lifecycle, /actualDepartureUtc: new Date\(departedAt\)/);
    assert.match(lifecycle, /actualArrivalUtc: new Date\(arrivedAt\)/);
});

test('gate / terminal: assignment is not a change', () => {
    assert.equal(compareAirportField(null, '17'), 'ASSIGNED');
    assert.equal(compareAirportField('17', '22'), 'CHANGED');
    assert.equal(compareAirportField('17', null), 'NONE');
    assert.equal(compareAirportField('d', 'D'), 'NONE');
    assert.equal(compareAirportField(null, 'D'), 'ASSIGNED');
    const worker = read('workers/guardianWorker.ts');
    assert.match(worker, /compareAirportField\(previousState\.departureGate, newDepGate\)/);
    assert.match(worker, /compareAirportField\(before, after\) !== 'CHANGED'/);
});

test('terminal change: near departure notifies, far is silent', () => {
    const terminal = (hoursToDeparture: number) => ({ type: 'GATE_CHANGE', subType: 'terminal_change_departure', previous: { terminal: 'D' }, current: { terminal: 'B', hoursToDeparture, ...ctx } });
    const near = must(decideNotification(terminal(3)));
    assert.equal(near.subject, 'QF549 terminal changed to B');
    assert.equal(near.category, 'GATE');
    assert.equal(decideNotification(terminal(20)).notify, false);
});

const landed = (over: Partial<NormalizedFlight> = {}): NormalizedFlight => ({
    ...parseAeroDataBoxResponse([{ status: 'Arrived', departure: { airport: { iata: 'BNE' } }, arrival: { airport: { iata: 'SYD' } } }], 'QF549', '2026-10-15', 'MOCK')!,
    scheduledArrivalUtc: '2026-10-15T10:50:00.000Z',
    predictedArrivalUtc: '2026-10-15T11:10:00.000Z',
    runwayArrivalUtc: '2026-10-15T11:39:00.000Z',
    ...over,
});

test('once landed the actual arrival is the final delay, not the estimate', () => {
    assert.equal(actualArrivalUtc(landed()), '2026-10-15T11:39:00.000Z');
    assert.equal(bestArrivalEstimateUtc(landed()), '2026-10-15T11:39:00.000Z');
    assert.equal(arrivalDelayMinutes(landed()), 49);
    const enroute = landed({ status: 'active', runwayDepartureUtc: '2026-10-15T09:02:00.000Z' });
    assert.equal(actualArrivalUtc(enroute), null);
    assert.equal(actualDepartureUtc(enroute), '2026-10-15T09:02:00.000Z');
    assert.equal(arrivalDelayMinutes(enroute), 20);
    const final = must(decideNotification({ type: 'DELAY', previous: '0min', current: { delayMinutes: 49, final: true, ...ctx } }));
    assert.equal(final.subject, 'QF549 arrived 49 minutes late');
});

test('preferences suppress exactly their own category', () => {
    const delay = must(decideNotification({ type: 'DELAY', previous: '0min', current: { delayMinutes: 45, ...ctx } }));
    const cancel = must(decideNotification({ type: 'CANCELLED', current: ctx }));
    const schedule = must(decide('18:15', '18:50'));
    const gate = must(decideNotification({ type: 'GATE_CHANGE', subType: 'gate_change_departure', previous: { departureGate: '17' }, current: { departureGate: '18', hoursToDeparture: 2, ...ctx } }));
    const off = { disruptionAlerts: false };
    assert.equal(isCategoryEnabled(delay.category, off), false);
    assert.equal(isCategoryEnabled(cancel.category, off), false); // chosen policy: no hidden override
    assert.equal(isCategoryEnabled(schedule.category, off), true);
    assert.equal(isCategoryEnabled(schedule.category, { scheduleChangeAlerts: false }), false);
    assert.equal(isCategoryEnabled(gate.category, { gateAlerts: false }), false);
    assert.equal(isCategoryEnabled(delay.category, { gateAlerts: false, scheduleChangeAlerts: false }), true);
    assert.equal(isCategoryEnabled(cancel.category, null), true);
});

test('notifier records a preference suppression as skipped and never dispatches or retries it', () => {
    assert.equal(PREFERENCE_SUPPRESSED_REASON, 'User notification preference disabled');
    const notifier = read('services/notifications/guardianNotifier.ts');
    const block = notifier.slice(notifier.indexOf('if (!isCategoryEnabled'), notifier.indexOf('const notifications: Promise<void>[]'));
    assert.match(block, /persistSkippedDelivery\(eventId, event\.tripId, 'EMAIL', PREFERENCE_SUPPRESSED_REASON\)/);
    assert.match(block, /recordSkippedDelivery\(event\.alertEventId, 'EMAIL', PREFERENCE_SUPPRESSED_REASON\)/);
    assert.match(block, /return;/);
    assert.doesNotMatch(block, /attemptDispatch/);
    // a 'skipped' row is final for the claim logic, and delivery idempotency is intact
    assert.match(notifier, /return \{ kind: 'skip', reason: 'already-finalized' \}/);
    assert.match(notifier, /claimNotificationDelivery/);
    assert.match(notifier, /MAX_STALE_RECLAIM_ATTEMPTS/);
});

test('settings load and save exactly the enforced preferences', () => {
    const settings = read('app/[locale]/dashboard/settings/page.tsx');
    assert.match(settings, /fetch\('\/api\/user\/preferences', \{ method: 'GET' \}\)/);
    assert.match(settings, /JSON\.stringify\(\{ disruptionAlerts, scheduleChangeAlerts, gateAlerts, criticalAlerts \}\)/);
    assert.match(settings, /disruptionOffWarning/);
    assert.doesNotMatch(settings, /priceDropAlerts|weeklySummary|compensationAlerts/);
    const api = read('app/api/user/preferences/route.ts');
    const notifier = read('services/notifications/guardianNotifier.ts');
    for (const field of ['disruptionAlerts', 'scheduleChangeAlerts', 'gateAlerts']) {
        assert.ok(api.includes(field), `api ${field}`);
        assert.match(read('services/notifications/guardianPreferences.ts'), new RegExp(`${field}: true`)); // read server-side
    }
    assert.match(api, /if \(value === undefined\) continue;/); // partial update
    for (const l of ['en', 'tr', 'de']) {
        const v = JSON.parse(read(`messages/${l}.json`)).GuardianV2;
        assert.ok(v.settingsNotifications.disruptionOffWarning && v.scheduleHistory.total && v.airportInfo.na);
    }
});

test('QF549 unchanged schedule sends nothing', () => {
    assert.equal(decide('18:15', '18:15'), null);
});

test('schema additions are additive and nullable or defaulted', () => {
    const sql = read('docs/phase_c_schema_2_rest.sql').split('\n').filter((l) => !l.startsWith('--')).join('\n');
    assert.doesNotMatch(sql, /\bDROP\b|ALTER TYPE/i);
    for (const line of sql.split('\n').filter((l) => l.includes('NOT NULL'))) assert.match(line, /DEFAULT true/);
    assert.match(read('docs/phase_c_schema_1_enum.sql'), /ADD VALUE 'SCHEDULE_CHANGE'/);
});
