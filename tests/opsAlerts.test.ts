import { test } from 'node:test';
import { createOpsLimits } from '@/lib/ops/limits';
import { leaseMarker } from '@/lib/ops/check';
import assert from 'node:assert/strict';
import { createHmac, createHash } from 'node:crypto';

import { isQStashAuthorized } from '@/lib/guardian/qstashAuth';
import { CHECKPOINT_OFFSETS_MS, isFinishedStatus, nextCheckpoint } from '@/lib/ops/checkpoints';
import { decideAlert } from '@/lib/ops/alertPolicy';
import { buildAlert, escapeHtml } from '@/lib/ops/alertMessages';
import { sendOpsSms, toE164, type TwilioFactory } from '@/lib/ops/sms';
import { runOpsCheck, type CheckableFlight, type CheckDeps, type CheckPatch, type CheckStore } from '@/lib/ops/check';
import { handleRefresh } from '@/lib/ops/refresh';
import { classifyDue, OVERDUE_DROP_AFTER_MS } from '@/lib/ops/publishDue';
import { handleCreate, MANUAL_REFRESH_GAP_MS, type OpsDeps, type OpsRecord, type OpsStore } from '@/lib/ops/api';
import { parseAeroDataBoxResponse, type NormalizedFlight } from '@/lib/flightData/aerodatabox';
import { getMockAeroDataBoxPayload } from '@/lib/flightData/mock';
import type { FlightLookupResult } from '@/lib/flightData/client';
import type { OpsStatus } from '@/lib/ops/status';

const T = (iso: string) => new Date(`2026-12-01T${iso}:00Z`);
const ARRIVAL = T('10:30');
const DATE = '2026-12-01';

// ── QStash signature ────────────────────────────────────────────────────────

const KEYS = { QSTASH_CURRENT_SIGNING_KEY: 'current-key', QSTASH_NEXT_SIGNING_KEY: 'next-key' };
const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');
function qstashSignature(body: string, key: string, over: Record<string, unknown> = {}): string {
    const now = Math.floor(Date.now() / 1000);
    const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = b64url(JSON.stringify({ iss: 'Upstash', sub: 'https://app.test/api/ops/flights/check', exp: now + 300, nbf: now - 10, iat: now, jti: 'j1', body: createHash('sha256').update(body).digest('base64url'), ...over }));
    return `${header}.${payload}.${createHmac('sha256', key).update(`${header}.${payload}`).digest('base64url')}`;
}
const withEnv = async <T,>(env: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> => {
    const saved: Record<string, string | undefined> = {};
    for (const k of Object.keys(env)) { saved[k] = process.env[k]; if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
    try { return await fn(); } finally { for (const k of Object.keys(env)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
};
const req = (body: string, signature?: string) =>
    new Request('https://app.test/api/ops/flights/check', { method: 'POST', body, headers: signature ? { 'upstash-signature': signature } : {} });

test('QStash: unsigned, wrongly signed, tampered-body and unconfigured requests are all rejected; a correctly signed one passes', async () => {
    const body = JSON.stringify({ flightId: 'f1', runAt: '2026-12-01T08:30:00.000Z' });
    await withEnv({ ...KEYS, NODE_ENV: 'production' }, async () => {
        assert.equal(await isQStashAuthorized(req(body), body, 'T'), false, 'unsigned');
        assert.equal(await isQStashAuthorized(req(body, 'garbage'), body, 'T'), false, 'garbage');
        assert.equal(await isQStashAuthorized(req(body, qstashSignature(body, 'attacker-key')), body, 'T'), false, 'wrong key');
        assert.equal(await isQStashAuthorized(req(body, qstashSignature(body, 'current-key', { exp: 1 })), body, 'T'), false, 'expired');
        const good = qstashSignature(body, 'current-key');
        assert.equal(await isQStashAuthorized(req(body, good), body, 'T'), true, 'valid (current key)');
        assert.equal(await isQStashAuthorized(req(body, qstashSignature(body, 'next-key')), body, 'T'), true, 'valid (rotated key)');
        assert.equal(await isQStashAuthorized(req('{"flightId":"other"}', good), '{"flightId":"other"}', 'T'), false, 'body changed after signing');
    });
    await withEnv({ QSTASH_CURRENT_SIGNING_KEY: undefined, QSTASH_NEXT_SIGNING_KEY: undefined, NODE_ENV: 'production' }, async () => {
        assert.equal(await isQStashAuthorized(req(body, qstashSignature(body, 'current-key')), body, 'T'), false, 'keys not configured');
    });
});

test('QStash: the check route answers 401 for unsigned and badly signed calls, before any lookup', async () => {
    const { POST } = await import('@/app/api/ops/flights/check/route');
    const body = JSON.stringify({ flightId: 'f1', runAt: '2026-12-01T08:30:00.000Z' });
    await withEnv({ ...KEYS, NODE_ENV: 'production' }, async () => {
        assert.equal((await POST(req(body))).status, 401);
        assert.equal((await POST(req(body, qstashSignature(body, 'attacker-key')))).status, 401);
    });
});

test('QStash: the publish-due route is signed the same way', async () => {
    const { POST } = await import('@/app/api/ops/flights/publish-due/route');
    await withEnv({ ...KEYS, NODE_ENV: 'production' }, async () => {
        assert.equal((await POST(req('{}'))).status, 401);
        assert.equal((await POST(req('{}', qstashSignature('{}', 'attacker-key')))).status, 401);
    });
});

// ── checkpoint scheduling ───────────────────────────────────────────────────

const plan = (now: Date, over: Partial<{ status: OpsStatus; estimated: Date | null; scheduled: Date | null }> = {}) =>
    nextCheckpoint(now, { flightDate: DATE, status: over.status ?? 'ON_TIME', scheduledArrival: over.scheduled === undefined ? ARRIVAL : over.scheduled, estimatedArrival: over.estimated === undefined ? ARRIVAL : over.estimated });

test('checkpoints: T-4h, T-2h, T-1h, T-30m, T+15m in order', () => {
    assert.deepEqual(CHECKPOINT_OFFSETS_MS.map((m) => m / 60000), [-240, -120, -60, -30, 15]);
    const seen: string[] = [];
    let now = T('00:00');
    for (let i = 0; i < 5; i++) {
        const next = plan(now)!;
        seen.push(next.toISOString().slice(11, 16));
        now = next;
    }
    assert.deepEqual(seen, ['06:30', '08:30', '09:30', '10:00', '10:45']);
});

test('checkpoints: ones already in the past are skipped', () => {
    assert.equal(plan(T('07:00'))!.toISOString().slice(11, 16), '08:30');   // T-4h gone
    assert.equal(plan(T('09:45'))!.toISOString().slice(11, 16), '10:00');   // only T-30m and T+15m left
    assert.equal(plan(T('10:10'))!.toISOString().slice(11, 16), '10:45');
});

test('checkpoints: a delayed estimate moves the remaining checkpoints with it', () => {
    const late = plan(T('08:00'), { estimated: T('13:30') })!;              // 3 h late: T-4h is now 09:30
    assert.equal(late.toISOString().slice(11, 16), '09:30');
});

test('checkpoints: after T+15m a flight still in the air gets a 30-minute tail for 3 hours, then monitoring ends', () => {
    assert.equal(plan(T('10:50'))!.toISOString().slice(11, 16), '11:20');
    assert.equal(plan(T('13:00'))!.toISOString().slice(11, 16), '13:30');
    assert.equal(plan(T('13:30')), null, 'three hours past the estimate: stop');
});

test('checkpoints: LANDED and CANCELLED stop monitoring at once; DIVERTED keeps going', () => {
    assert.equal(plan(T('06:00'), { status: 'LANDED' }), null);
    assert.equal(plan(T('06:00'), { status: 'CANCELLED' }), null);
    assert.ok(plan(T('06:00'), { status: 'DIVERTED' }));
    assert.equal(isFinishedStatus('LANDED') && isFinishedStatus('CANCELLED') && !isFinishedStatus('DIVERTED') && !isFinishedStatus('DELAYED'), true);
});

test('checkpoints: an unverified flight (no times) is planned from noon UTC of its date', () => {
    assert.equal(plan(T('00:00'), { status: 'UNKNOWN', estimated: null, scheduled: null })!.toISOString().slice(11, 16), '08:00');
});

// ── alert policy / de-duplication ───────────────────────────────────────────

test('alerts: delay moves of 15+ minutes alert; smaller moves and repeats do not', () => {
    const cur = (status: OpsStatus, delayMinutes: number | null) => ({ status, delayMinutes });
    assert.deepEqual(decideAlert({ status: 'ON_TIME', delayMinutes: 0 }, cur('DELAYED', 25)), { alert: true, kind: 'DELAYED' });
    assert.deepEqual(decideAlert({ status: 'DELAYED', delayMinutes: 25 }, cur('DELAYED', 25)), { alert: false }, 'same delay again');
    assert.deepEqual(decideAlert({ status: 'DELAYED', delayMinutes: 25 }, cur('DELAYED', 35)), { alert: false }, '+10 min wobble');
    assert.deepEqual(decideAlert({ status: 'DELAYED', delayMinutes: 25 }, cur('DELAYED', 40)), { alert: true, kind: 'DELAYED' }, '+15 min');
    assert.deepEqual(decideAlert({ status: 'DELAYED', delayMinutes: 60 }, cur('DELAYED', 40)), { alert: true, kind: 'DELAYED' }, 'improved by 20');
    assert.deepEqual(decideAlert({ status: 'DELAYED', delayMinutes: 25 }, cur('ON_TIME', 5)), { alert: true, kind: 'ON_TIME' }, 'back on schedule');
    assert.deepEqual(decideAlert({ status: 'ON_TIME', delayMinutes: 0 }, cur('EARLY', -20)), { alert: true, kind: 'EARLY' });
    assert.deepEqual(decideAlert({ status: 'ON_TIME', delayMinutes: 0 }, cur('EARLY', -10)), { alert: false });
    assert.deepEqual(decideAlert({ status: null, delayMinutes: null }, cur('ON_TIME', 3)), { alert: false }, 'first verified, on time');
    assert.deepEqual(decideAlert({ status: null, delayMinutes: null }, cur('DELAYED', 40)), { alert: true, kind: 'DELAYED' }, 'first verified, already late');
    assert.deepEqual(decideAlert({ status: 'ON_TIME', delayMinutes: 0 }, cur('UNKNOWN', null)), { alert: false });
});

test('alerts: CANCELLED, DIVERTED and LANDED alert once each; repeats and later noise do not', () => {
    assert.deepEqual(decideAlert({ status: 'ON_TIME', delayMinutes: 0 }, { status: 'CANCELLED', delayMinutes: null }), { alert: true, kind: 'CANCELLED' });
    assert.deepEqual(decideAlert({ status: 'CANCELLED', delayMinutes: null }, { status: 'CANCELLED', delayMinutes: null }), { alert: false });
    assert.deepEqual(decideAlert({ status: 'ON_TIME', delayMinutes: 0 }, { status: 'DIVERTED', delayMinutes: 120 }), { alert: true, kind: 'DIVERTED' });
    assert.deepEqual(decideAlert({ status: 'DIVERTED', delayMinutes: 120 }, { status: 'DIVERTED', delayMinutes: 200 }), { alert: false });
    assert.deepEqual(decideAlert({ status: 'DIVERTED', delayMinutes: 120 }, { status: 'LANDED', delayMinutes: 200 }), { alert: true, kind: 'LANDED' });
    assert.deepEqual(decideAlert({ status: 'DELAYED', delayMinutes: 30 }, { status: 'LANDED', delayMinutes: 32 }), { alert: true, kind: 'LANDED' });
    assert.deepEqual(decideAlert({ status: 'LANDED', delayMinutes: 32 }, { status: 'LANDED', delayMinutes: 32 }), { alert: false });
    assert.deepEqual(decideAlert({ status: 'LANDED', delayMinutes: 0 }, { status: 'DELAYED', delayMinutes: 60 }), { alert: false });
});

// ── the check runner ────────────────────────────────────────────────────────

const provider = (status: NormalizedFlight['status'], delayMinutes: number | null): FlightLookupResult => {
    const base = parseAeroDataBoxResponse(getMockAeroDataBoxPayload('XX1000', DATE), 'XX1000', DATE, 'MOCK')!;
    return {
        ok: true,
        flight: {
            ...base, status, scheduledArrivalUtc: ARRIVAL.toISOString(),
            revisedArrivalUtc: delayMinutes === null ? null : new Date(ARRIVAL.getTime() + delayMinutes * 60000).toISOString(),
            predictedArrivalUtc: null, runwayArrivalUtc: null, arrivalTerminal: '2', arrivalGate: 'B4',
            destination: { ...base.destination, iata: 'MAD' }, origin: { ...base.origin, iata: 'FRA' },
        },
    };
};

function baseFlight(over: Partial<CheckableFlight> = {}): CheckableFlight {
    return {
        id: 'f1', userId: 'u1', ownerEmail: 'owner@example.com', flightNumber: 'XX1000', flightDate: DATE, guestName: 'Ann <b>Lee</b>',
        driverName: 'Dan', driverPhone: '+61400000000', pickupNote: 'Sign: LEE', origin: 'FRA', destination: 'MAD',
        scheduledArrival: ARRIVAL, estimatedArrival: ARRIVAL, status: 'ON_TIME', terminal: null, gate: null, delayMinutes: 0,
        shareToken: 'S'.repeat(32), lastCheckedAt: null, createdAt: T('00:00'), alertEmail: null, lastAlertStatus: 'ON_TIME',
        lastAlertDelayMinutes: 0, lastAlertedAt: null, nextCheckAt: T('08:30'), lastManualRefreshAt: null, ...over,
    };
}

function harness(flight: CheckableFlight | null = baseFlight(), over: Partial<{
    lookups: FlightLookupResult[]; emailOk: boolean; smsOutcome: string; reuse: boolean; saveThrows: boolean;
}> = {}) {
    const state = { flight, emails: [] as { to: string; subject: string; text: string; html: string }[], sms: [] as { to: string | null; body: string }[], lookups: 0, published: [] as string[], clock: T('08:30') };
    const queue = [...(over.lookups ?? [provider('scheduled', 0)])];
    const store: CheckStore = {
        async findForCheck() { return state.flight; },
        async claimCheck(_id, runAt) {
            if (!state.flight || state.flight.nextCheckAt?.getTime() !== runAt.getTime()) return 'STALE';
            state.flight.nextCheckAt = leaseMarker(runAt);
            return 'CLAIMED';
        },
        async releaseClaim(_id, runAt) {
            if (state.flight && state.flight.nextCheckAt?.getTime() === leaseMarker(runAt).getTime()) state.flight.nextCheckAt = runAt;
        },
        async findFreshSnapshot() {
            return over.reuse ? { checkedAt: T('08:20'), origin: 'FRA', destination: 'MAD', scheduledArrival: ARRIVAL, estimatedArrival: T('10:55'), status: 'DELAYED', terminal: '1', gate: null, delayMinutes: 25 } : null;
        },
        async saveCheck(_id, patch: CheckPatch) {
            if (over.saveThrows) throw new Error('db down');
            const f = state.flight!;
            if (patch.snapshot) Object.assign(f, patch.snapshot);
            if (patch.lastCheckedAt) f.lastCheckedAt = patch.lastCheckedAt;
            f.nextCheckAt = patch.nextCheckAt;
            if (patch.alerted) { f.lastAlertStatus = patch.alerted.status; f.lastAlertDelayMinutes = patch.alerted.delayMinutes; f.lastAlertedAt = patch.alerted.at; }
        },
    };
    const deps: CheckDeps = {
        store,
        limits: { reserve: async () => true },
        lookup: async () => { state.lookups++; return queue.length > 1 ? queue.shift()! : queue[0]; },
        sendEmail: async (to, subject, text, html) => { state.emails.push({ to, subject, text, html }); return over.emailOk === false ? { success: false, error: 'boom' } : { success: true }; },
        sendSms: async (to, body) => { state.sms.push({ to, body }); return { outcome: (over.smsOutcome ?? 'SENT') as 'SENT' }; },
        publishCheck: async (_id, at) => { state.published.push(at.toISOString().slice(11, 16)); },
        shareUrl: (token) => `https://app.test/ops/share/${token}`,
        now: () => state.clock,
    };
    const run = (at: Date, runAt?: Date) => { state.clock = at; return runOpsCheck(deps, 'f1', { runAt: runAt ?? state.flight?.nextCheckAt ?? at }); };
    return { state, deps, run };
}

test('runner: a delay of 25 minutes emails the operator once - owner address, ETA, delta, terminal/gate, guest, driver link - and texts the driver', async () => {
    const h = harness(baseFlight(), { lookups: [provider('scheduled', 25)] });
    const out = await h.run(T('08:30'));
    assert.equal(out.result, 'CHECKED');
    assert.equal(h.state.emails.length, 1);
    const mail = h.state.emails[0];
    assert.equal(mail.to, 'owner@example.com');
    assert.match(mail.subject, /XX1000 delayed by 25 min · ETA 10:55 UTC/);
    for (const needle of ['delayed by 25 min', '10:55 UTC', 'Terminal 2, Gate B4', 'https://app.test/ops/share/' + 'S'.repeat(32)]) assert.ok(mail.text.includes(needle), needle);
    assert.ok(!mail.html.includes('<b>Lee</b>'), 'guest name is HTML-escaped');
    assert.ok(mail.html.includes('&lt;b&gt;Lee&lt;/b&gt;'));
    assert.equal(h.state.sms.length, 1);
    assert.equal(h.state.sms[0].to, '+61400000000');
    assert.match(h.state.sms[0].body, /XX1000 delayed by 25 min\. ETA 10:55 UTC\. Terminal 2, Gate B4\..*https:\/\/app\.test\/ops\/share\//);
    assert.ok(h.state.sms[0].body.length < 300, 'concise');
    assert.equal(h.state.flight!.lastAlertDelayMinutes, 25);
    assert.ok(h.state.flight!.lastAlertedAt);
});

test('runner: alertEmail overrides the owner address', async () => {
    const h = harness(baseFlight({ alertEmail: 'dispatch@fleet.example' }), { lookups: [provider('scheduled', 25)] });
    await h.run(T('08:30'));
    assert.equal(h.state.emails[0].to, 'dispatch@fleet.example');
});

test('runner: the same delay on the next checkpoints sends nothing more; a further 15+ minutes does; a wobble does not', async () => {
    const h = harness(baseFlight(), { lookups: [provider('scheduled', 25), provider('scheduled', 25), provider('scheduled', 35), provider('scheduled', 45)] });
    await h.run(T('08:30'));                        // 25 → alert #1
    await h.run(T('09:30'));                        // 25 again
    await h.run(T('10:00'));                        // 35 (+10): wobble
    assert.equal(h.state.emails.length, 1);
    await h.run(T('10:45'));                        // 45 (+20 from 25): alert #2
    assert.equal(h.state.emails.length, 2);
    assert.equal(h.state.sms.length, 2);
});

test('runner: a duplicate or superseded QStash delivery is STALE - no provider call, no alert, no second publish', async () => {
    const h = harness(baseFlight(), { lookups: [provider('scheduled', 25)] });
    const runAt = h.state.flight!.nextCheckAt!;
    assert.equal((await h.run(T('08:30'), runAt)).result, 'CHECKED');
    const callsAfterFirst = { lookups: h.state.lookups, emails: h.state.emails.length, published: h.state.published.length };
    assert.equal((await h.run(T('08:30'), runAt)).result, 'STALE');           // QStash delivered it twice
    assert.equal((await h.run(T('08:31'), T('06:30'))).result, 'STALE');      // an older, superseded checkpoint
    assert.deepEqual({ lookups: h.state.lookups, emails: h.state.emails.length, published: h.state.published.length }, callsAfterFirst);
});

test('runner: a deleted flight is STALE (QStash must not retry it)', async () => {
    const h = harness(null);
    assert.equal((await runOpsCheck(h.deps, 'gone', { runAt: T('08:30') })).result, 'STALE');
});

test('runner: LANDED sends one alert and ends monitoring; later deliveries do nothing', async () => {
    const h = harness(baseFlight({ lastAlertStatus: 'DELAYED', lastAlertDelayMinutes: 25, status: 'DELAYED', delayMinutes: 25 }), { lookups: [provider('landed', 27)] });
    const out = await h.run(T('10:45'));
    assert.equal(out.result === 'CHECKED' && out.nextCheckAt, null);
    assert.equal(h.state.flight!.nextCheckAt, null);
    assert.equal(h.state.published.length, 0, 'nothing further published');
    assert.equal(h.state.emails.length, 1);
    assert.match(h.state.emails[0].subject, /landed/);
    assert.equal((await h.run(T('11:30'), T('11:15'))).result, 'STALE');
    assert.equal(h.state.emails.length, 1);
});

test('runner: CANCELLED sends one alert (no ETA) and ends monitoring', async () => {
    const h = harness(baseFlight(), { lookups: [provider('cancelled', null)] });
    await h.run(T('08:30'));
    assert.equal(h.state.emails.length, 1);
    assert.match(h.state.emails[0].subject, /CANCELLED/);
    assert.ok(!/ETA/.test(h.state.emails[0].subject));
    assert.equal(h.state.flight!.nextCheckAt, null);
    assert.equal(h.state.published.length, 0);
});

test('runner: a flight already LANDED or CANCELLED in the database does nothing, even for a manual refresh', async () => {
    for (const status of ['LANDED', 'CANCELLED'] as const) {
        const h = harness(baseFlight({ status, lastAlertStatus: status, nextCheckAt: T('08:30') }));
        assert.equal((await h.run(T('08:30'), T('08:30'))).result, 'FINISHED');
        assert.equal(h.state.lookups, 0);
        const m = harness(baseFlight({ status, lastAlertStatus: status, nextCheckAt: T('09:00') }));
        assert.equal((await runOpsCheck(m.deps, 'f1', { manual: true })).result, 'FINISHED');
        assert.equal(m.state.lookups, 0);
        assert.equal(m.state.flight!.nextCheckAt, null);
    }
});

test('runner: the next checkpoint is saved and published after a check', async () => {
    const h = harness(baseFlight(), { lookups: [provider('scheduled', 0)] });
    const out = await h.run(T('08:30'));
    assert.equal(out.result === 'CHECKED' && out.nextCheckAt, '2026-12-01T09:30:00.000Z');
    assert.equal(h.state.flight!.nextCheckAt?.toISOString(), '2026-12-01T09:30:00.000Z');
    assert.deepEqual(h.state.published, ['09:30']);
    assert.equal(h.state.emails.length, 0);
});

test('runner: provider trouble keeps the last facts, sends no alert, and still plans the next checkpoint', async () => {
    const h = harness(baseFlight(), { lookups: [{ ok: false, code: 'QUOTA_BLOCKED', message: 'quota' }] });
    const out = await h.run(T('08:30'));
    assert.ok(out.result === 'CHECKED' && out.facts === 'UNCHANGED_PROVIDER_ISSUE');
    assert.equal(h.state.emails.length, 0);
    assert.equal(h.state.flight!.status, 'ON_TIME');
    assert.equal(h.state.flight!.lastCheckedAt, null, 'a failed check is not a check');
    assert.deepEqual(h.state.published, ['09:30']);
});

test('runner: a snapshot another flight fetched in the last 15 minutes is reused - no provider call', async () => {
    const h = harness(baseFlight(), { reuse: true });
    const out = await h.run(T('08:30'));
    assert.ok(out.result === 'CHECKED' && out.facts === 'REUSED');
    assert.equal(h.state.lookups, 0);
    assert.equal(h.state.emails.length, 1);          // the reused facts show a 25-minute delay
});

test('runner: SMS not configured / invalid number never blocks the email', async () => {
    for (const smsOutcome of ['SKIPPED_NOT_CONFIGURED', 'SKIPPED_INVALID_NUMBER', 'FAILED']) {
        const h = harness(baseFlight(), { lookups: [provider('scheduled', 25)], smsOutcome });
        const out = await h.run(T('08:30'));
        assert.ok(out.result === 'CHECKED' && out.email === 'SENT' && out.alert === 'SENT', smsOutcome);
        assert.equal(h.state.flight!.lastAlertDelayMinutes, 25);
    }
    // an SMS function that throws is contained as well
    const h = harness(baseFlight(), { lookups: [provider('scheduled', 25)] });
    h.deps.sendSms = async () => { throw new Error('twilio exploded'); };
    const out = await runOpsCheck(h.deps, 'f1', { runAt: T('08:30') });
    assert.ok(out.result === 'CHECKED' && out.email === 'SENT' && out.sms === 'FAILED');
});

test('runner: no driver phone → no SMS attempt', async () => {
    const h = harness(baseFlight({ driverPhone: null }), { lookups: [provider('scheduled', 25)] });
    await h.run(T('08:30'));
    assert.equal(h.state.sms.length, 0);
    assert.equal(h.state.emails.length, 1);
});

test('runner: email failure with a delivered SMS still counts as told; both failing does not, so the next check retries', async () => {
    const smsOnly = harness(baseFlight(), { lookups: [provider('scheduled', 25)], emailOk: false });
    await smsOnly.run(T('08:30'));
    assert.equal(smsOnly.state.flight!.lastAlertDelayMinutes, 25);

    const none = harness(baseFlight(), { lookups: [provider('scheduled', 25)], emailOk: false, smsOutcome: 'FAILED' });
    const first = await none.run(T('08:30'));
    assert.ok(first.result === 'CHECKED' && first.alert === 'NOT_DELIVERED');
    assert.equal(none.state.flight!.lastAlertedAt, null);
    assert.equal(none.state.flight!.lastAlertDelayMinutes, 0, 'baseline not advanced');
    none.deps.sendEmail = async (to, subject, text, html) => { none.state.emails.push({ to, subject, text, html }); return { success: true }; };
    const second = await none.run(T('09:30'));
    assert.ok(second.result === 'CHECKED' && second.alert === 'SENT');
    assert.equal(none.state.flight!.lastAlertDelayMinutes, 25);
});

test('runner: no recipient at all (no alertEmail, no owner email, no phone) is reported, not silently dropped', async () => {
    const h = harness(baseFlight({ ownerEmail: null, driverPhone: null }), { lookups: [provider('scheduled', 25)] });
    const out = await h.run(T('08:30'));
    assert.ok(out.result === 'CHECKED' && out.email === 'NO_RECIPIENT' && out.alert === 'NOT_DELIVERED');
});

test('runner: an unexpected failure releases the claim so QStash\'s retry can run the check', async () => {
    const h = harness(baseFlight(), { lookups: [provider('scheduled', 25)], saveThrows: true });
    const runAt = h.state.flight!.nextCheckAt!;
    await assert.rejects(() => h.run(T('08:30'), runAt), /db down/);
    assert.equal(h.state.flight!.nextCheckAt?.getTime(), runAt.getTime());
});

// ── messages ────────────────────────────────────────────────────────────────

test('messages: HTML escaping and the driver link', () => {
    assert.equal(escapeHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    const c = buildAlert('DELAYED', { flightNumber: 'XX1', flightDate: DATE, guestName: '<script>alert(1)</script>', pickupNote: 'a & b', origin: 'FRA', destination: 'MAD', scheduledArrival: ARRIVAL, estimatedArrival: T('11:00'), status: 'DELAYED', terminal: null, gate: null, delayMinutes: 30 }, 'https://app.test/ops/share/x');
    assert.ok(!c.html.includes('<script>'));
    assert.ok(c.html.includes('href="https://app.test/ops/share/x"'));
    assert.ok(!/compensation|EU\s?261|claim/i.test(c.subject + c.text + c.html + c.sms), 'no consumer compensation copy');
});

// ── SMS ─────────────────────────────────────────────────────────────────────

const TW = { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_FROM_NUMBER: '+15005550006' };

test('sms: only international numbers are accepted', () => {
    assert.equal(toE164('+61 400 000 000'), '+61400000000');
    assert.equal(toE164('+1 (415) 555-0100'), '+14155550100');
    for (const bad of ['0400 000 000', '', null, undefined, '+0123456789', '+12', 'call me', '+61 400 000 000 ext 5']) assert.equal(toE164(bad as string), null, String(bad));
});

test('sms: unconfigured Twilio, a missing number or a bad number is a named result, never an exception, and never reaches the SDK', async () => {
    let loaded = 0;
    const factory: TwilioFactory = async () => { loaded++; throw new Error('should not load'); };
    assert.equal((await sendOpsSms('+61400000000', 'hi', {}, factory)).outcome, 'SKIPPED_NOT_CONFIGURED');
    assert.equal((await sendOpsSms('+61400000000', 'hi', { TWILIO_ACCOUNT_SID: 'AC1' }, factory)).outcome, 'SKIPPED_NOT_CONFIGURED');
    assert.equal((await sendOpsSms(null, 'hi', { ...TW, VERCEL_ENV: 'production' }, factory)).outcome, 'SKIPPED_NO_NUMBER');
    assert.equal((await sendOpsSms('0400 000 000', 'hi', { ...TW, VERCEL_ENV: 'production' }, factory)).outcome, 'SKIPPED_INVALID_NUMBER');
    assert.equal(loaded, 0);
});

test('sms: outside production it is mocked (no real text); in production it sends; a Twilio error is FAILED, not thrown', async () => {
    const sent: Record<string, string>[] = [];
    const ok: TwilioFactory = async () => ({ messages: { create: async (a) => { sent.push(a); return { sid: 'SM1' }; } } });
    assert.equal((await sendOpsSms('+61400000000', 'hi', TW, ok)).outcome, 'MOCKED');
    assert.equal(sent.length, 0);
    assert.equal((await sendOpsSms('+61 400 000 000', 'hi', { ...TW, VERCEL_ENV: 'production' }, ok)).outcome, 'SENT');
    assert.deepEqual(sent[0], { to: '+61400000000', body: 'hi', from: '+15005550006' });
    assert.equal((await sendOpsSms('+61400000000', 'hi', { ...TW, OPS_SMS_FORCE_LIVE: 'true' }, ok)).outcome, 'SENT');
    const { TWILIO_FROM_NUMBER: _drop, ...noFrom } = TW;
    await sendOpsSms('+61400000000', 'hi', { ...noFrom, TWILIO_MESSAGING_SERVICE_SID: 'MG1', VERCEL_ENV: 'production' }, ok);
    assert.equal(sent.at(-1)!.messagingServiceSid, 'MG1');
    const bad: TwilioFactory = async () => ({ messages: { create: async () => { throw new Error('21211 invalid number'); } } });
    const failed = await sendOpsSms('+61400000000', 'hi', { ...TW, VERCEL_ENV: 'production' }, bad);
    assert.equal(failed.outcome, 'FAILED');
    assert.match(failed.error ?? '', /21211/);
});

// ── manual refresh ──────────────────────────────────────────────────────────

function refreshHarness(userId: string | null, rows: { id: string; userId: string; lastManualRefreshAt: Date | null }[]) {
    const calls: string[] = [];
    const h = harness(baseFlight({ nextCheckAt: T('09:30') }), { lookups: [provider('scheduled', 25)] });
    const store = {
        async claimManualRefresh(id: string, uid: string, now: Date, gap: number) {
            calls.push('claim');
            const row = rows.find((r) => r.id === id && r.userId === uid);
            if (!row) return { status: 'NOT_FOUND' as const };
            if (row.lastManualRefreshAt && row.lastManualRefreshAt.getTime() > now.getTime() - gap) return { status: 'TOO_SOON' as const, availableAt: new Date(row.lastManualRefreshAt.getTime() + gap) };
            row.lastManualRefreshAt = now;
            return { status: 'CLAIMED' as const };
        },
    };
    return { h, calls, run: (id: string) => handleRefresh({ getUserId: async () => userId, store, check: h.deps, now: () => T('08:40') }, id) };
}

test('refresh: signed-out → 401; someone else\'s flight → 404 like a missing one; neither runs a check', async () => {
    const rows = [{ id: 'f1', userId: 'u1', lastManualRefreshAt: null }];
    const anon = refreshHarness(null, rows);
    assert.equal((await anon.run('f1')).status, 401);
    assert.deepEqual(anon.calls, []);
    const other = refreshHarness('u2', rows);
    const r = await other.run('f1');
    assert.equal(r.status, 404);
    assert.deepEqual(r.body, (await other.run('missing')).body);
    assert.equal(other.h.state.lookups, 0);
    assert.equal(rows[0].lastManualRefreshAt, null);
});

test('refresh: once per 10 minutes per flight - a second click is 429 with Retry-After and costs no provider call', async () => {
    const rows: { id: string; userId: string; lastManualRefreshAt: Date | null }[] = [{ id: 'f1', userId: 'u1', lastManualRefreshAt: null }];
    const t = refreshHarness('u1', rows);
    const first = await t.run('f1');
    assert.equal(first.status, 200);
    assert.equal(t.h.state.lookups, 1);
    assert.equal(t.h.state.emails.length, 1, 'a meaningful change found by a manual refresh still alerts');
    const second = await t.run('f1');
    assert.equal(second.status, 429);
    assert.equal(t.h.state.lookups, 1);
    assert.equal((second.body as { retryAfterSeconds: number }).retryAfterSeconds, MANUAL_REFRESH_GAP_MS / 1000);
    assert.equal(second.headers?.['Retry-After'], String(MANUAL_REFRESH_GAP_MS / 1000));
    // 11 minutes later it works again
    rows[0].lastManualRefreshAt = new Date(T('08:40').getTime() - 11 * 60000);
    assert.equal((await t.run('f1')).status, 200);
});

// ── publish-due selection ───────────────────────────────────────────────────

test('publish-due: publishes checkpoints entering the 6-day window and overdue ones; drops very old ones; ignores the rest', () => {
    const now = T('04:00');
    const day = 86400000;
    const at = (ms: number) => new Date(now.getTime() + ms);
    const rows = [
        { id: 'far', nextCheckAt: at(20 * day) },            // not yet
        { id: 'sixDays', nextCheckAt: at(5.5 * day) },       // just entered the window
        { id: 'inWindowAlready', nextCheckAt: at(2 * day) }, // published at creation / earlier run
        { id: 'soon', nextCheckAt: at(60 * 60000) },         // upcoming, already published
        { id: 'overdue', nextCheckAt: at(-2 * 3600000) },
        { id: 'justDue', nextCheckAt: at(-5 * 60000) },      // QStash is delivering it right now
        { id: 'ancient', nextCheckAt: at(-(OVERDUE_DROP_AFTER_MS + 60000)) },
    ];
    const out = Object.fromEntries(classifyDue(now, rows).map((d) => [d.id, `${d.action}:${d.reason}`]));
    assert.deepEqual(out, {
        sixDays: 'PUBLISH:ENTERED_WINDOW',
        overdue: 'PUBLISH:OVERDUE',
        ancient: 'DROP:OVERDUE_TOO_OLD',
    });
});

// ── creating a flight schedules its first checkpoint ────────────────────────

function createDeps(over: Partial<OpsDeps> = {}, lookupResult: FlightLookupResult = provider('scheduled', 0)) {
    const created: unknown[] = [];
    const published: { id: string; at: string }[] = [];
    const store: OpsStore = {
        async create(data) { created.push(data); return { ...data, id: 'new1', createdAt: T('00:00') } as OpsRecord; },
        async listForUser() { return []; }, async deleteOwned() { return false; }, async countCreatedSince() { return 0; },
        async countFromDate() { return 0; }, async findFreshSnapshot() { return null; }, async claimManualRefresh() { return { status: 'NOT_FOUND' as const }; },
    };
    const deps: OpsDeps = {
        getUserId: async () => 'u1', store, limits: { reserve: async () => true }, lookup: async () => lookupResult,
        publishCheck: async (id, at) => { published.push({ id, at: at.toISOString().slice(11, 16) }); },
        now: () => T('07:00'), ...over,
    };
    return { deps, created, published };
}

test('create: schedules the first FUTURE checkpoint (past ones skipped) and stores the alert baseline', async () => {
    const { deps, created, published } = createDeps();
    const res = await handleCreate(deps, { flightNumber: 'XX1000', flightDate: DATE, alertEmail: ' Dispatch@Fleet.example ' });
    assert.equal(res.status, 201);
    assert.deepEqual(published, [{ id: 'new1', at: '08:30' }], 'T-4h (06:30) is in the past at 07:00');
    const row = created[0] as OpsRecord;
    assert.equal(row.nextCheckAt?.toISOString(), '2026-12-01T08:30:00.000Z');
    assert.equal(row.alertEmail, 'dispatch@fleet.example');
    assert.equal(row.lastAlertStatus, row.status);
    assert.equal(row.lastAlertDelayMinutes, row.delayMinutes);
    assert.equal(row.lastAlertedAt, null);
});

test('create: an already landed or cancelled flight schedules nothing; an invalid alert email is rejected', async () => {
    for (const status of ['landed', 'cancelled'] as const) {
        const { deps, published, created } = createDeps({}, provider(status, 0));
        assert.equal((await handleCreate(deps, { flightNumber: 'XX1000', flightDate: DATE })).status, 201);
        assert.deepEqual(published, []);
        assert.equal((created[0] as OpsRecord).nextCheckAt, null);
    }
    const { deps } = createDeps();
    const bad = await handleCreate(deps, { flightNumber: 'XX1000', flightDate: DATE, alertEmail: 'not an email' });
    assert.equal(bad.status, 400);
    assert.equal((bad.body as { field: string }).field, 'alertEmail');
});

test('create: a scheduler failure does not fail the request', async () => {
    const { deps } = createDeps({ publishCheck: async () => { throw new Error('qstash down'); } });
    assert.equal((await handleCreate(deps, { flightNumber: 'XX1000', flightDate: DATE })).status, 201);
});

// ── email footer opt-out ────────────────────────────────────────────────────

test('email: ops alerts omit the compensation disclaimer; every other email keeps it', async () => {
    const { deliverEmail } = await import('@/lib/email/deliver');
    const bodies: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
        bodies.push(String(init?.body));
        return new Response(JSON.stringify({ Messages: [{ Status: 'success', To: [{ MessageID: 1 }] }] }), { status: 200 });
    }) as typeof fetch;
    try {
        await withEnv({ EMAIL_FORCE_LIVE: 'true', EMAIL_PROVIDER: 'mailjet', MAILJET_API_KEY: 'k', MAILJET_SECRET_KEY: 's', NOTIFICATION_FROM_EMAIL: 'FlightAgent <alerts@example.com>', APP_BASE_URL: 'https://app.test' }, async () => {
            const ops = await deliverEmail('ops-alert', { to: 'a@b.co', subject: 's', text: 'hello', html: '<html><body>hello</body></html>' }, { omitLegalFooter: true });
            const normal = await deliverEmail('other', { to: 'a@b.co', subject: 's', text: 'hello', html: '<html><body>hello</body></html>' });
            assert.ok(ops.success && normal.success, JSON.stringify({ ops, normal }));
        });
    } finally {
        globalThis.fetch = realFetch;
    }
    assert.equal(bodies.length, 2);
    assert.ok(!/law firm|Compensation information/.test(bodies[0]), 'ops alert has no disclaimer');
    assert.ok(/law firm/.test(bodies[1]), 'default send keeps the disclaimer');
});

// -- hardening ---------------------------------------------------------------

test('runner: an undelivered final alert is retried without another provider call', async () => {
    const h = harness(baseFlight(), { lookups: [provider('cancelled', null)], emailOk: false, smsOutcome: 'FAILED' });
    const first = await h.run(T('08:30'));
    assert.ok(first.result === 'CHECKED' && first.nextCheckAt);
    h.deps.sendEmail = async () => ({ success: true });
    const second = await h.run(T('09:00'));
    assert.ok(second.result === 'CHECKED' && second.facts === 'STORED' && second.alert === 'SENT');
    assert.equal(second.nextCheckAt, null);
    assert.equal(h.state.lookups, 1);
});

test('runner: a reused snapshot keeps the time the provider was really asked', async () => {
    const h = harness(baseFlight(), { reuse: true });
    await h.run(T('08:30'));
    assert.deepEqual(h.state.flight!.lastCheckedAt, T('08:20'));
});

test('runner: a checkpoint held by another run is BUSY so that QStash retries', async () => {
    const h = harness();
    h.deps.store.claimCheck = async () => 'BUSY';
    assert.equal((await h.run(T('08:30'))).result, 'BUSY');
    assert.equal(h.state.lookups, 0);
});

test('runner: message and lookup ceilings stop the spend', async () => {
    const h = harness(baseFlight(), { lookups: [provider('scheduled', 25)] });
    h.deps.limits = { reserve: async (action) => action === 'lookup' };
    const out = await h.run(T('08:30'));
    assert.ok(out.result === 'CHECKED' && out.email === 'LIMITED' && out.sms === 'LIMITED');
    assert.equal(h.state.emails.length + h.state.sms.length, 0);
    const none = harness();
    none.deps.limits = { reserve: async () => false };
    await none.run(T('08:30'));
    assert.equal(none.state.lookups, 0);
});

test('limits: counted per account and per module, independent of stored flights', async () => {
    const used = new Map<string, number>();
    const store = {
        takeSlot: async (provider: string, period: string, limit: number) => {
            const key = `${provider}|${period}`;
            if ((used.get(key) ?? 0) >= limit) return false;
            used.set(key, (used.get(key) ?? 0) + 1);
            return true;
        },
    };
    const limits = createOpsLimits(store, () => T('08:00'), { OPS_SMS_DAILY_CAP: '1', OPS_SMS_MONTHLY_CAP: '2' });
    assert.equal(await limits.reserve('sms', 'a'), true);
    assert.equal(await limits.reserve('sms', 'a'), false);
    assert.equal(await limits.reserve('sms', 'b'), true);
    assert.equal(await limits.reserve('sms', 'c'), false);
});

test('create: links are refused in the fields repeated in alerts', async () => {
    for (const field of ['guestName', 'pickupNote']) {
        const { deps } = createDeps();
        const res = await handleCreate(deps, { flightNumber: 'XX1000', flightDate: DATE, [field]: 'see https://evil.example' });
        assert.equal(res.status, 400, field);
    }
});

test('create: the add ceiling answers 429 and the lookup ceiling saves unverified', async () => {
    const capped = createDeps({ limits: { reserve: async () => false } });
    assert.equal((await handleCreate(capped.deps, { flightNumber: 'XX1000', flightDate: DATE })).status, 429);
    assert.equal(capped.created.length, 0);
    let lookups = 0;
    const quiet = createDeps({ limits: { reserve: async (a) => a === 'add' }, lookup: async () => { lookups++; return provider('scheduled', 0); } });
    const res = await handleCreate(quiet.deps, { flightNumber: 'XX1000', flightDate: DATE });
    assert.equal((res.body as { lookup: string }).lookup, 'QUOTA');
    assert.equal(lookups, 0);
});
