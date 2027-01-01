import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AFTER_CHECK_MS, parsePrefs, planReminders, type ReminderSegment, type ReminderTrip } from '@/lib/reminders/plan';
import { syncTripReminders, type ReminderDb, type ReminderRow } from '@/lib/reminders/sync';
import { deliverReminder, MAX_ATTEMPTS } from '@/lib/reminders/deliver';
import { areRemindersOpenTo } from '@/lib/reminders/access';
import { departureText, reminderEmail } from '@/lib/reminders/email';

process.env.INTERNAL_MONITORING_EMAILS = 'tester@test';
const NOW = new Date('2027-01-02T00:00:00Z');
const HOUR = 3600000;
const at = (h: number) => new Date(NOW.getTime() + h * HOUR);
const seg = (id: string, origin: string, destination: string, dep: number, arr: number): ReminderSegment => ({
    id, airlineCode: 'QF', flightNumber: id, origin, destination, departureDate: at(dep), scheduledDepartureUtc: at(dep), scheduledArrivalUtc: at(arr),
});
const PREFS = { tripDaysBefore: 3, checkInHoursBefore: 24, airportHoursBefore: 3 };
const trip = (): ReminderTrip => ({ status: 'ACTIVE', snapshot: null, segments: [seg('a', 'BNE', 'SIN', 100, 108), seg('b', 'SIN', 'LHR', 110, 124)] });

function world(initial = trip()) {
    const state = { trip: initial, prefs: { ...PREFS } as typeof PREFS | null, rows: [] as ReminderRow[], published: [] as string[] };
    const match = (r: any, where: any) => Object.entries(where).every(([k, v]: [string, any]) => (v instanceof Date ? r[k].getTime() === v.getTime() : r[k] === v));
    const db: ReminderDb = {
        monitoredTrip: { findUnique: async () => ({ ...state.trip, user: { email: 'tester@test', reminderPreference: state.prefs } }) },
        tripReminder: {
            findMany: async ({ where }: any) => state.rows.filter((r) => match(r, where)).map((r) => ({ ...r })),
            findUnique: async ({ where }: any) => { const r = state.rows.find((x) => x.id === where.id); return r ? { ...r } : null; },
            create: async ({ data }: any) => {
                if (state.rows.some((r) => r.segmentId === data.segmentId && r.kind === data.kind)) throw Object.assign(new Error('dup'), { code: 'P2002' });
                state.rows.push({ id: `r${state.rows.length + 1}`, status: 'SCHEDULED', messageId: null, attempts: 0, ...data });
            },
            updateMany: async ({ where, data }: any) => { const hit = state.rows.filter((r) => match(r, where)); hit.forEach((r) => Object.assign(r, data)); return { count: hit.length }; },
        },
    };
    const publish = async (row: { id: string; runAt: Date }) => { state.published.push(`${row.id}@${row.runAt.toISOString()}`); return `m${state.published.length}`; };
    const row = (segmentId: string, kind: string) => state.rows.find((r) => r.segmentId === segmentId && r.kind === kind)!;
    return { state, db, publish, row, sync: (now = NOW) => syncTripReminders(db, publish, 't1', now) };
}

test('a connection gets one airport and trip reminder, and check-in per flight', () => {
    const plan = planReminders(trip(), PREFS, NOW).map((p) => `${p.segmentId}:${p.kind}:${(p.runAt.getTime() - NOW.getTime()) / HOUR}`);
    const late = AFTER_CHECK_MS / HOUR;
    assert.deepEqual(plan.sort(), [`a:AIRPORT:${97 + late}`, `a:CHECK_IN:${76 + late}`, `a:TRIP:${28 + late}`, `b:CHECK_IN:${86 + late}`]);
});

test('nothing is planned for stopped, cancelled, departed or untimed flights, or by default', () => {
    assert.deepEqual(planReminders({ ...trip(), status: 'ARCHIVED' }, PREFS, NOW), []);
    assert.deepEqual(planReminders(trip(), { tripDaysBefore: 0, checkInHoursBefore: 0, airportHoursBefore: 0 }, NOW), []);
    assert.ok(planReminders({ ...trip(), snapshot: { status: 'CANCELLED' } }, PREFS, NOW).every((p) => p.segmentId === 'b'));
    assert.deepEqual(planReminders(trip(), PREFS, at(200)), []);
    const untimed = trip();
    untimed.segments = [{ ...untimed.segments[0], scheduledDepartureUtc: null }];
    assert.deepEqual(planReminders(untimed, PREFS, NOW), []);
});

test('only offered settings are accepted', () => {
    assert.deepEqual(parsePrefs(PREFS), PREFS);
    for (const bad of [null, {}, { ...PREFS, tripDaysBefore: 5 }, { ...PREFS, airportHoursBefore: '3' }]) assert.equal(parsePrefs(bad), null);
});

test('syncing twice creates and publishes each reminder once', async () => {
    const w = world();
    await w.sync();
    await w.sync();
    assert.equal(w.state.rows.length, 4);
    assert.equal(w.state.published.length, 4);
});

test('turning a setting off or stopping the trip cancels; turning it on again revives', async () => {
    const w = world();
    await w.sync();
    w.state.prefs = { ...PREFS, checkInHoursBefore: 0 };
    await w.sync();
    assert.equal(w.row('a', 'CHECK_IN').status, 'CANCELLED');
    assert.equal(w.row('a', 'AIRPORT').status, 'SCHEDULED');
    w.state.prefs = { ...PREFS };
    await w.sync();
    assert.equal(w.row('a', 'CHECK_IN').status, 'SCHEDULED');
    w.state.trip = { ...w.state.trip, status: 'ARCHIVED' };
    await w.sync();
    assert.ok(w.state.rows.every((r) => r.status === 'CANCELLED'));
});

test('a reminder is sent once, even if the message is delivered twice', async () => {
    const w = world();
    await w.sync();
    const id = w.row('a', 'CHECK_IN').id;
    let sent = 0;
    const send = async () => { sent++; return { success: true }; };
    const due = at(76.2);
    const [first, second] = await Promise.all([deliverReminder(w.db, w.publish, send, id, due), deliverReminder(w.db, w.publish, send, id, due)]);
    assert.deepEqual([first, second].sort(), ['ignored', 'sent']);
    assert.equal(await deliverReminder(w.db, w.publish, send, id, due), 'ignored');
    assert.equal(sent, 1);
    await w.sync(due);
    assert.equal(w.row('a', 'CHECK_IN').status, 'SENT');
});

test('an irrelevant or early delivery sends nothing', async () => {
    const send = async () => { throw new Error('must not send'); };
    const moved = world();
    await moved.sync();
    const id = moved.row('a', 'CHECK_IN').id;
    moved.state.trip.segments[0] = seg('a', 'BNE', 'SIN', 130, 138); // delayed to a later time
    assert.equal(await deliverReminder(moved.db, moved.publish, send, id, at(76.2)), 'ignored');
    assert.equal(moved.row('a', 'CHECK_IN').runAt.getTime(), at(106).getTime() + AFTER_CHECK_MS, 're-planned, not sent');
    const cancelled = world();
    await cancelled.sync();
    cancelled.state.trip = { ...cancelled.state.trip, snapshot: { status: 'CANCELLED' } };
    assert.equal(await deliverReminder(cancelled.db, cancelled.publish, send, cancelled.row('a', 'CHECK_IN').id, at(76.2)), 'ignored');
    assert.equal(cancelled.row('a', 'CHECK_IN').status, 'CANCELLED');
    assert.equal(await deliverReminder(cancelled.db, cancelled.publish, send, 'nope', at(76.2)), 'ignored');
});

test('a failed send is retried a limited number of times', async () => {
    const w = world();
    await w.sync();
    const id = w.row('a', 'CHECK_IN').id;
    const send = async () => ({ success: false, error: 'provider down' });
    const outcomes = [];
    for (let i = 0; i <= MAX_ATTEMPTS; i++) outcomes.push(await deliverReminder(w.db, w.publish, send, id, at(76.2)));
    assert.deepEqual(outcomes, ['retry', 'retry', 'failed', 'ignored']);
});

test('times are airport-local when known and labelled UTC otherwise, in each language', () => {
    const departureUtc = new Date('2027-01-02T19:00:00Z');
    for (const locale of ['en', 'tr', 'de'] as const) {
        const local = departureText({ departureUtc, departureLocal: '2027-01-03T06:00' }, locale);
        assert.match(local, /06:00/);
        assert.doesNotMatch(local, /UTC/);
        assert.match(departureText({ departureUtc, departureLocal: null }, locale), /19:00.*UTC/);
        const mail = reminderEmail('AIRPORT', { flight: 'EK415', origin: 'SYD', destination: 'DXB', departureUtc, departureLocal: null, tripUrl: 'https://x/t' }, locale);
        assert.match(mail.subject, /EK415/);
        assert.match(mail.text, /https:\/\/x\/t/);
    }
});

test('a departure moved earlier re-plans; one that is long overdue is dropped, not sent', async () => {
    const w = world();
    await w.sync();
    w.state.trip.segments[0] = seg('a', 'BNE', 'SIN', 90, 98);
    await w.sync();
    assert.equal(w.row('a', 'CHECK_IN').runAt.getTime(), at(66).getTime() + AFTER_CHECK_MS);
    const send = async () => { throw new Error('must not send'); };
    assert.equal(await deliverReminder(w.db, w.publish, send, w.row('a', 'CHECK_IN').id, at(70)), 'ignored');
    assert.equal(w.row('a', 'CHECK_IN').status, 'SKIPPED');
});

test('a repeat of a reminder already sent for the account is skipped', async () => {
    const w = world();
    await w.sync();
    const id = w.row('a', 'CHECK_IN').id;
    assert.equal(await deliverReminder(w.db, w.publish, async () => ({ success: false, duplicate: true }), id, at(76.2)), 'duplicate');
    assert.equal(w.row('a', 'CHECK_IN').status, 'SKIPPED');
});

test('on live data only internal testers get reminders', async () => {
    const live = { VERCEL_ENV: 'production', INTERNAL_MONITORING_EMAILS: 'tester@test' };
    assert.equal(areRemindersOpenTo('tester@test', live), true);
    assert.equal(areRemindersOpenTo('other@test', { ...live, FLIGHT_MONITORING_PUBLIC: 'true' }), false);
    assert.equal(areRemindersOpenTo('other@test', { ...live, REMINDERS_PUBLIC: 'true' }), true);
});

test('a timed-out send is not repeated; a clear rejection is retried', async () => {
    const w = world();
    await w.sync();
    const id = w.row('a', 'CHECK_IN').id;
    let calls = 0;
    const timedOut = async () => { calls++; return { success: false, unconfirmed: true, error: 'timeout' }; };
    assert.equal(await deliverReminder(w.db, w.publish, timedOut, id, at(76.2)), 'unconfirmed');
    assert.equal(await deliverReminder(w.db, w.publish, timedOut, id, at(76.2)), 'ignored');
    assert.equal(calls, 1);
    assert.equal(w.row('a', 'CHECK_IN').status, 'FAILED');

    const other = world();
    await other.sync();
    const rejected = async () => ({ success: false, error: 'HTTP 401' });
    assert.equal(await deliverReminder(other.db, other.publish, rejected, other.row('a', 'CHECK_IN').id, at(76.2)), 'retry');
});
