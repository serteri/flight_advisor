import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { NormalizedFlight } from '@/lib/flightData/aerodatabox';
import { lookupFlightMovements } from '@/lib/flightData/client';
import { buildAlertEmail, describeChange } from '@/lib/transfers/alerts';
import { MAX_ALERT_ATTEMPTS, runRefresh, type RefreshDeps } from '@/lib/transfers/refresh';
import type { DueFlight, PendingAlert, RefreshStore } from '@/lib/transfers/refreshStore';
import { MAX_REFRESHES_PER_FLIGHT, nextCheckAt } from '@/lib/transfers/schedule';
import { publishWakes, wakeSlots } from '@/lib/transfers/wake';

const at = (time: string) => new Date(`2026-01-15T${time}:00.000Z`);
const NOW = at('14:30');

// XX1180 mock: CDG→JFK, due 17:30Z, arrived 20:35Z.
const flight = (over: Partial<DueFlight> = {}): DueFlight => ({
    id: 'f1', userId: 'alice', flightNumber: 'XX1180', flightDate: '2026-01-15', origin: 'CDG', destination: 'JFK',
    destinationTimeZone: 'America/New_York', scheduledArrival: at('17:30'), estimatedArrival: null, status: 'ON_TIME',
    terminal: '1', gate: null, refreshCount: 0, nextCheckAt: NOW, alertedArrival: at('17:30'), ...over,
});

function setup(due: DueFlight[], over: Partial<RefreshDeps> = {}) {
    const saved = new Map<string, Record<string, unknown>>();
    const pending: PendingAlert[] = [];
    const finished: string[] = [];
    const sent: string[] = [];
    const calls = { lookup: 0 };
    const wakes: Date[] = [];
    const upcoming: Date[] = [];
    const store: RefreshStore = {
        listDue: async () => due,
        claim: async () => true,
        save: async (id, data) => { saved.set(id, { ...saved.get(id), ...data }); },
        listPendingAlerts: async () => pending,
        listCheckTimes: async () => upcoming,
        claimAlert: async () => true,
        finishAlert: async (a) => { finished.push(a.id); },
    };
    const deps: RefreshDeps = {
        store,
        lookup: async (n, d, k) => { calls.lookup++; return lookupFlightMovements(n, d, k); },
        reserveRefresh: async () => 'OK',
        sendEmail: async (m) => { sent.push(m.to); return { success: true }; },
        url: (path) => `https://app.test${path}`,
        scheduleWakes: async (times) => { wakes.push(...times); },
        now: () => NOW,
        ...over,
    };
    return { deps, saved, pending, finished, sent, calls, wakes, upcoming };
}

const alert = (attempts: number): PendingAlert => ({
    id: 'f1', flightNumber: 'XX1180', guestName: 'Guest', shareToken: 't', alertMessage: 'Landed.', alertAt: NOW,
    alertAttempts: attempts, user: { email: 'owner@example.test' },
});

test('schedule: next checkpoint after now, none once final or capped', () => {
    const base = { expectedArrival: at('17:30'), status: null, refreshCount: 0 };
    assert.deepEqual(nextCheckAt({ ...base, now: at('08:00') }), at('14:30'));
    assert.deepEqual(nextCheckAt({ ...base, now: at('14:30') }), at('16:00'));
    assert.deepEqual(nextCheckAt({ ...base, now: at('17:10') }), at('17:50'));
    assert.equal(nextCheckAt({ ...base, now: at('19:00') }), null);
    assert.equal(nextCheckAt({ ...base, status: 'LANDED', now: at('08:00') }), null);
    assert.equal(nextCheckAt({ ...base, refreshCount: MAX_REFRESHES_PER_FLIGHT, now: at('08:00') }), null);
});

test('alerts: only meaningful changes, measured from the last alerted arrival', () => {
    const before = { status: 'ON_TIME' as const, alertedArrival: at('17:30'), terminal: '1' };
    const after = { status: 'ON_TIME' as const, arrival: at('17:44'), terminal: '1', timeZone: 'UTC' };
    assert.equal(describeChange(before, after), null);
    assert.match(describeChange(before, { ...after, status: 'DELAYED', arrival: at('17:45') })!, /15 min later/);
    assert.match(describeChange(before, { ...after, terminal: '4' })!, /from 1 to 4/);
    assert.match(describeChange(before, { ...after, status: 'CANCELLED' })!, /cancelled/);
    assert.equal(describeChange({ ...before, status: 'CANCELLED' }, { ...after, status: 'CANCELLED' }), null);
});

test('alert email escapes guest input', () => {
    const mail = buildAlertEmail({ to: 'a@b.test', flightNumber: 'XX1', guestName: '<img src=x>', message: 'm', boardUrl: 'u', driverUrl: 'd' });
    assert.doesNotMatch(mail.html, /<img/);
});

test('refresh: stores the new arrival, raises an alert and stops after landing', async () => {
    const s = setup([flight()]);
    const summary = await runRefresh(s.deps);
    assert.equal(summary.checked, 1);
    const row = s.saved.get('f1')!;
    assert.equal(row.status, 'LANDED');
    assert.deepEqual(row.estimatedArrival, at('20:35'));
    assert.equal(row.delayMinutes, 185);
    assert.equal(row.nextCheckAt, null);
    assert.equal(row.alertPending, true);
    assert.match(String(row.alertMessage), /Landed/);
});

test('refresh: guests on one flight share a provider call', async () => {
    const s = setup([flight(), flight({ id: 'f2', userId: 'bob' })]);
    assert.equal((await runRefresh(s.deps)).checked, 2);
    assert.equal(s.calls.lookup, 1);
});

test('refresh: an unclaimed or long-past flight costs nothing', async () => {
    const taken = setup([flight()]);
    taken.deps.store.claim = async () => false;
    await runRefresh(taken.deps);
    const old = setup([flight({ scheduledArrival: at('01:00') })]);
    assert.equal((await runRefresh(old.deps)).expired, 1);
    assert.equal(taken.calls.lookup + old.calls.lookup, 0);
    assert.equal(old.saved.get('f1')!.nextCheckAt, null);
});

test('refresh: caps and quota blocks retry later without using up checks', async () => {
    const capped = setup([flight()], { reserveRefresh: async () => 'MODULE_MONTHLY_LIMIT' });
    await runRefresh(capped.deps);
    assert.equal(capped.calls.lookup, 0);
    const blocked = setup([flight()], { lookup: async () => ({ ok: false, code: 'QUOTA_BLOCKED', message: '' }) });
    await runRefresh(blocked.deps);
    for (const s of [capped, blocked]) {
        assert.deepEqual(s.saved.get('f1'), { refreshCount: 0, nextCheckAt: at('15:30') });
    }
});

test('refresh: provider errors count, keep the data and are retried', async () => {
    const s = setup([flight()], { lookup: async () => ({ ok: false, code: 'HTTP_ERROR', message: '' }) });
    assert.equal((await runRefresh(s.deps)).failed, 1);
    assert.deepEqual(s.saved.get('f1'), { refreshCount: 1, nextCheckAt: at('14:50') });
});

test('refresh: another route under the same number is never applied', async () => {
    const s = setup([flight({ origin: 'LHR' })]);
    await runRefresh(s.deps);
    assert.ok(!('status' in s.saved.get('f1')!));
});

test('refresh: a response without status keeps what was known', async () => {
    const real = await lookupFlightMovements('XX1180', '2026-01-15', 'DEP_MINUS_3H');
    assert.ok(real.ok);
    const blank: NormalizedFlight = {
        ...real.flights[0], status: 'unknown', revisedArrivalUtc: null, predictedArrivalUtc: null,
        runwayArrivalUtc: null, arrivalTerminal: null,
    };
    const s = setup([flight({ status: 'DELAYED', estimatedArrival: at('18:30'), alertedArrival: at('18:30') })],
        { lookup: async () => ({ ok: true, flights: [blank] }) });
    await runRefresh(s.deps);
    const row = s.saved.get('f1')!;
    assert.equal(row.status, 'DELAYED');
    assert.deepEqual(row.estimatedArrival, at('18:30'));
    assert.equal(row.terminal, '1');
    assert.ok(!('alertPending' in row));
});

test('alerts: sent to the owner; failures are retried, then dropped', async () => {
    const ok = setup([]);
    ok.pending.push(alert(0));
    assert.equal((await runRefresh(ok.deps)).alertsSent, 1);
    assert.deepEqual(ok.sent, ['owner@example.test']);
    assert.deepEqual(ok.finished, ['f1']);

    const failing: Partial<RefreshDeps> = { sendEmail: async () => ({ success: false }) };
    const first = setup([], failing);
    first.pending.push(alert(0));
    await runRefresh(first.deps);
    assert.deepEqual(first.finished, []);
    const last = setup([], failing);
    last.pending.push(alert(MAX_ALERT_ATTEMPTS - 1));
    await runRefresh(last.deps);
    assert.deepEqual(last.finished, ['f1']);
});

test('wake-ups: shared 5-minute slots, never early, nothing beyond the horizon', async () => {
    const times = [at('15:01'), at('15:04'), at('15:05'), at('10:00'), new Date('2026-01-20T00:00:00Z')];
    assert.deepEqual(wakeSlots(times, NOW), [at('14:35'), at('15:05'), at('15:10')]);
    // A failing publish is swallowed and the others still go out.
    const published: Date[] = [];
    await publishWakes(async (slot) => {
        if (published.push(slot) === 1) throw new Error('qstash down');
    }, [at('15:01'), at('16:01')], NOW);
    assert.equal(published.length, 2);
});

test('refresh: an idle run schedules nothing; only the sweep reads upcoming checks', async () => {
    const idle = setup([]);
    idle.upcoming.push(at('16:00'));
    await runRefresh(idle.deps);
    assert.deepEqual(idle.wakes, []);
    await runRefresh(idle.deps, { sweep: true });
    assert.deepEqual(idle.wakes, [at('16:00')]);
});

test('refresh: schedules its own retry', async () => {
    const s = setup([flight()], { lookup: async () => ({ ok: false, code: 'HTTP_ERROR', message: '' }) });
    await runRefresh(s.deps);
    assert.deepEqual(s.wakes, [at('14:50')]);
});
