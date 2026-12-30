import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { effectivePlan, isTrialExpired } from '../lib/billing/effectivePlan';

const NOW = new Date('2026-12-30T12:00:00Z');
const trial = { subscriptionPlan: 'PRO', isPremium: true, subscriptionStatus: 'trialing', trialEndsAt: new Date('2026-06-07T00:00:00Z'), stripeCurrentPeriodEnd: new Date('2026-06-07T00:00:00Z') };

test('an expired trial that never became a subscription gives no paid access', () => {
    const current = effectivePlan(trial, NOW);
    assert.equal(current.subscriptionPlan, 'FREE');
    assert.equal(current.isPremium, false);
    assert.equal(current.subscriptionStatus, 'trial_expired');
});

test('running trials, paid periods and free users are left as stored', () => {
    assert.equal(isTrialExpired({ ...trial, trialEndsAt: new Date('2027-01-05T00:00:00Z') }, NOW), false);
    assert.equal(isTrialExpired({ ...trial, stripeCurrentPeriodEnd: new Date('2027-01-05T00:00:00Z') }, NOW), false);
    assert.equal(isTrialExpired({ ...trial, subscriptionStatus: 'active' }, NOW), false);
    // Inside the webhook grace period nothing changes.
    assert.equal(isTrialExpired({ ...trial, trialEndsAt: new Date('2026-12-30T11:00:00Z'), stripeCurrentPeriodEnd: null }, NOW), false);
    const free = { subscriptionPlan: 'FREE', isPremium: false, subscriptionStatus: null };
    assert.deepEqual(effectivePlan(free, NOW), free);
});

test('webhook: an unpaid end of trial is recorded and can only remove access', () => {
    const route = readFileSync('app/api/webhooks/stripe/route.ts', 'utf8');
    const branch = route.slice(route.indexOf('!isEntitlingStatus'), route.indexOf('const priceId'));
    assert.match(branch, /stripeSubscriptionId: subscription\.id, subscriptionStatus: 'trialing'/);
    assert.match(branch, /subscriptionPlan: 'FREE', plan: 'FREE', isPremium: false/);
});

test('webhook: trial endings that do not convert arrive as updates', () => {
    const route = readFileSync('app/api/webhooks/stripe/route.ts', 'utf8');
    assert.match(route, /customer\.subscription\.updated'\) \{[\s\S]{0,200}!isEntitlingStatus/);
});
