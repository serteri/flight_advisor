/* eslint-disable @typescript-eslint/no-explicit-any -- in-memory delegate stubs */
// Runs the real notifier and retry worker against in-memory Prisma delegates.
// No database, no provider: the delegates and the email channel are replaced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../lib/prisma';
import { EmailChannel } from '../services/notifications/channels/email';
import { notifyGuardianEvent, suppressClaimEmail } from '../services/notifications/guardianNotifier';
import { processPendingAlertRetries } from '../services/notifications/alertRetryWorker';
import { decideNotification, factsFromAlertEvent, PREFERENCE_SUPPRESSED_REASON } from '../lib/guardian/notificationPolicy';
import { latestMeaningfulChange } from '../lib/guardian/tripPresentation';

process.env.APP_BASE_URL ??= 'https://app.example.test';
type Row = Record<string, any>;
const deliveries: Row[] = [];
const lifecycle: Row[] = [];
const sent: string[] = [];
let preferences: Row | null = null;
let retryQueue: Row[] = [];

const stub = (name: string, value: unknown) => Object.defineProperty(prisma, name, { value, configurable: true, writable: true });
stub('notificationPreference', { findUnique: async () => preferences });
stub('notificationDelivery', {
    create: async ({ data }: Row) => {
        if (deliveries.some((d) => d.eventId === data.eventId && d.channel === data.channel)) throw new Error('unique');
        const row = { id: `d${deliveries.length}`, ...data };
        deliveries.push(row);
        return row;
    },
    findUnique: async ({ where }: Row) => deliveries.find((d) => d.eventId === where.eventId_channel.eventId && d.channel === where.eventId_channel.channel) ?? null,
    updateMany: async () => ({ count: 0 }),
});
stub('alertNotificationDelivery', {
    create: async ({ data }: Row) => { lifecycle.push({ ...data }); return { id: `a${lifecycle.length}`, ...data }; },
    findMany: async () => retryQueue,
    update: async ({ where, data }: Row) => { const row = retryQueue.find((r) => r.id === where.id)!; Object.assign(row, data); return row; },
});
EmailChannel.getInstance().send = (async (to: string) => { sent.push(to); return { success: true, id: 'm1' }; }) as any;

const reset = (prefs: Row | null) => { preferences = prefs; deliveries.length = 0; lifecycle.length = 0; sent.length = 0; retryQueue = []; };
const user = { id: 'u1', email: 'traveller@example.test', phoneNumber: null, pushToken: null } as any;
const ctx = { origin: 'BNE', destination: 'SYD', airlineCode: 'QF', flightNumber: '549' };
const event = (type: string, current: Row, extra: Row = {}) =>
    ({ eventId: `t:${type}:x`, alertEventId: 'ae1', tripId: 't', severity: 'high', previous: '0min', detectedAt: '', type, current: { ...ctx, ...current }, ...extra }) as any;

const CASES = [
    ['disruptionAlerts', event('DELAY', { delayMinutes: 45 })],
    ['disruptionAlerts', event('CANCELLED', {})],
    ['scheduleChangeAlerts', event('SCHEDULE_CHANGE', { shiftMinutes: 45, originalShiftMinutes: 45, toldShiftMinutes: 0 })],
    ['gateAlerts', event('GATE_CHANGE', { departureGate: '18', hoursToDeparture: 2 }, { subType: 'gate_change_departure', previous: { departureGate: '17' } })],
    ['gateAlerts', event('GATE_CHANGE', { terminal: 'B', hoursToDeparture: 2 }, { subType: 'terminal_change_arrival', previous: { terminal: 'D' } })],
] as const;

test('each disabled preference suppresses delivery, stored as skipped with the reason', async () => {
    for (const [field, e] of CASES) {
        reset({ disruptionAlerts: true, scheduleChangeAlerts: true, gateAlerts: true, [field]: false });
        await notifyGuardianEvent(e, user);
        assert.deepEqual(sent, [], `${e.type} must not send`);
        assert.deepEqual(deliveries.map((d) => [d.status, d.lastError]), [['skipped', PREFERENCE_SUPPRESSED_REASON]]);
        assert.deepEqual(lifecycle.map((d) => [d.status, d.lastError]), [['SUPPRESSED', PREFERENCE_SUPPRESSED_REASON]]);
    }
});

test('the same events are delivered when the preference is on', async () => {
    for (const [, e] of CASES) {
        reset(null);
        stub('alertNotificationDelivery', {
            create: async ({ data }: Row) => ({ id: 'a1', ...data }),
            update: async () => ({ alertEventId: 'ae1', attempt: 1, maxAttempts: 3 }),
            findUnique: async () => ({ alertEventId: 'ae1', attempt: 1, maxAttempts: 3 }),
            findMany: async () => retryQueue,
        });
        stub('alertEvent', { update: async () => ({}) });
        await notifyGuardianEvent({ ...e, alertEventId: undefined }, user);
        assert.equal(sent.length, 1, `${e.type} must send`);
    }
});

test('the compensation-rights email follows the disruption preference, once and for good', async () => {
    reset({ disruptionAlerts: false, scheduleChangeAlerts: true, gateAlerts: true });
    assert.equal(await suppressClaimEmail('t', 'u1', 'COMPENSATION_CANCELLED'), true);
    preferences = { disruptionAlerts: true, scheduleChangeAlerts: true, gateAlerts: true };
    assert.equal(await suppressClaimEmail('t', 'u1', 'COMPENSATION_CANCELLED'), true); // not re-sent later
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].lastError, PREFERENCE_SUPPRESSED_REASON);
    assert.equal(await suppressClaimEmail('t2', 'u1', 'COMPENSATION_CANCELLED'), false);
});

test('a queued retry is dropped when the preference has been switched off', async () => {
    reset({ disruptionAlerts: false, scheduleChangeAlerts: true, gateAlerts: true });
    retryQueue = [{ id: 'r1', channel: 'EMAIL', status: 'RETRYING', attempt: 1, maxAttempts: 3,
        alertEvent: { sourceType: 'MONITORED_TRIP', eventType: 'DELAY_DETECTED', tripId: 't', user } }];
    stub('alertNotificationDelivery', {
        findMany: async () => retryQueue,
        update: async ({ data }: Row) => Object.assign(retryQueue[0], data),
    });
    const result = await processPendingAlertRetries();
    assert.deepEqual([result.attempted, sent.length], [0, 0]);
    assert.deepEqual([retryQueue[0].status, retryQueue[0].lastError, retryQueue[0].nextRetryAt], ['SUPPRESSED', PREFERENCE_SUPPRESSED_REASON, null]);
});

test('arrival terminal change is labelled as arrival, in the email and on the trip page', () => {
    const decision = decideNotification(CASES[4][1]);
    assert.ok(decision.notify);
    assert.match(decision.whatChanged, /^Arrival terminal changed from D to B/);
    const stored = factsFromAlertEvent({ eventType: 'TERMINAL_CHANGE', detectedAt: new Date(),
        payload: { eventId: 't:GATE_CHANGE:terminal_change_arrival:abc', previous: { terminal: 'D' }, current: { terminal: 'B', hoursToDeparture: 2 } } });
    assert.ok(stored?.kind === 'TERMINAL_CHANGE' && stored.which === 'arrival');
});

test('after landing the trip page presents the delay as final, not as an estimate', () => {
    const change = latestMeaningfulChange({
        status: 'ACTIVE',
        lastCheckedAt: new Date(),
        snapshot: { status: 'DELAYED', delayMinutes: 49, dataQuality: 'HIGH', statusDetail: 'status=DELAYED|delay=49|final=true|source=MOCK' },
        alertEvents: [{ eventType: 'DELAY_DETECTED', detectedAt: new Date(), payload: { previous: '0min', current: { delayMinutes: 130 } } }],
    } as any);
    assert.ok(change?.facts.kind === 'DELAY');
    assert.equal(change.facts.final, true);
    assert.equal(change.facts.minutes, 49);
});
