import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { checkoutPriceId, isEntitlingStatus, planForPriceId } from '@/lib/billing/entitlements';
import { isPaidCheckoutEnabled } from '@/lib/featureFlags';

const env = {
    STRIPE_SECRET_KEY: 'sk_live_x',
    STRIPE_PRO_MONTHLY_PRICE_ID: 'price_pro_m',
    STRIPE_ELITE_MONTHLY_PRICE_ID: 'price_elite_m',
    STRIPE_PRO_TEST_MONTHLY_PRICE_ID: 'price_pro_test',
    STRIPE_PRO_PRICE_ID: 'price_pro_legacy',
};

test('the plan comes from the price; unknown prices entitle nothing', () => {
    assert.equal(planForPriceId('price_pro_m', env), 'PRO');
    assert.equal(planForPriceId('price_elite_m', env), 'ELITE');
    assert.equal(planForPriceId('price_pro_legacy', env), 'PRO');
    assert.equal(planForPriceId('price_something_cheap', env), null);
    assert.equal(planForPriceId(undefined, env), null);
    assert.equal(planForPriceId('', { STRIPE_PRO_MONTHLY_PRICE_ID: '' }), null);
});

test('only paying or trialing subscriptions entitle', () => {
    for (const status of ['active', 'trialing', 'past_due']) assert.equal(isEntitlingStatus(status), true, status);
    for (const status of ['canceled', 'incomplete', 'incomplete_expired', 'unpaid', 'paused', undefined]) {
        assert.equal(isEntitlingStatus(status), false, String(status));
    }
});

test('checkout uses the approved price of the current Stripe mode, or none', () => {
    assert.equal(checkoutPriceId('PRO', 'monthly', env), 'price_pro_m');
    assert.equal(checkoutPriceId('PRO', 'monthly', { ...env, STRIPE_SECRET_KEY: 'sk_test_x' }), 'price_pro_test');
    assert.equal(checkoutPriceId('ELITE', 'yearly', env), null);
});

test('paid checkout is off unless explicitly enabled', () => {
    assert.equal(isPaidCheckoutEnabled({}), false);
    assert.equal(isPaidCheckoutEnabled({ PAID_CHECKOUT_ENABLED: '1' }), false);
    assert.equal(isPaidCheckoutEnabled({ PAID_CHECKOUT_ENABLED: 'true' }), true);
});

test('wiring: no client price, no metadata plan, every checkout handler gated', () => {
    const checkout = readFileSync('app/api/stripe/checkout/route.ts', 'utf8');
    assert.doesNotMatch(checkout, /priceId[^\n]*\}\s*=\s*await req\.json/);
    assert.doesNotMatch(checkout, /finalPriceId|SUBSCRIPTION_PLANS/);
    assert.equal(checkout.match(/if \(!isPaidCheckoutEnabled\(\)\)/g)?.length, 2);
    assert.match(readFileSync('app/api/checkout/route.ts', 'utf8'), /if \(!isPaidCheckoutEnabled\(\)\)/);
    for (const file of ['app/api/webhooks/stripe/route.ts', 'app/api/user/sync-subscription/route.ts', 'app/api/auth/user-tier/route.ts']) {
        const source = readFileSync(file, 'utf8');
        assert.match(source, /planForPriceId\(/, file);
        assert.doesNotMatch(source, /metadata\??\.plan\s*(\|\||===)|metadataPlan/, file);
    }
});

test('checkout handlers refuse before touching auth, the database or Stripe', async () => {
    const before = process.env.PAID_CHECKOUT_ENABLED;
    delete process.env.PAID_CHECKOUT_ENABLED;
    process.env.STRIPE_SECRET_KEY ||= 'sk_test_dummy';
    try {
        const { GET, POST } = await import('@/app/api/stripe/checkout/route');
        const legacy = await import('@/app/api/checkout/route');
        const request = () => new Request('http://localhost/api', { method: 'POST', body: '{}' });
        assert.equal((await GET(new Request('http://localhost/api?plan=PRO'))).status, 503);
        assert.equal((await POST(request())).status, 503);
        assert.equal((await legacy.POST(request())).status, 503);
    } finally {
        if (before !== undefined) process.env.PAID_CHECKOUT_ENABLED = before;
    }
});
