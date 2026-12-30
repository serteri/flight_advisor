// lib/billing/entitlements.ts
//
// The only place that says which Stripe prices we sell and what they entitle a
// user to. Plans are derived from the price ID on the subscription, never from
// metadata or anything the client sends.

export type PaidPlan = 'PRO' | 'ELITE';
export type BillingCycle = 'monthly' | 'yearly';

type Env = Record<string, string | undefined>;

// Every env name that has ever held one of our price IDs, so existing
// subscribers keep resolving.
const PRICE_ENV_NAMES: Record<PaidPlan, string[]> = {
    PRO: [
        'STRIPE_PRO_MONTHLY_PRICE_ID',
        'STRIPE_PRO_YEARLY_PRICE_ID',
        'STRIPE_PRO_TEST_MONTHLY_PRICE_ID',
        'STRIPE_PRO_TEST_YEARLY_PRICE_ID',
        'STRIPE_PRO_PRICE_ID',
    ],
    ELITE: [
        'STRIPE_ELITE_MONTHLY_PRICE_ID',
        'STRIPE_ELITE_YEARLY_PRICE_ID',
        'STRIPE_ELITE_TEST_MONTHLY_PRICE_ID',
        'STRIPE_ELITE_TEST_YEARLY_PRICE_ID',
        'STRIPE_ELITE_PRICE_ID',
    ],
};

const ENTITLING_STATUSES: ReadonlySet<string> = new Set(['trialing', 'active', 'past_due']);

export function planForPriceId(priceId: string | null | undefined, env: Env = process.env): PaidPlan | null {
    if (!priceId) return null;
    for (const plan of ['PRO', 'ELITE'] as const) {
        if (PRICE_ENV_NAMES[plan].some((name) => env[name] === priceId)) return plan;
    }
    return null;
}

export function isEntitlingStatus(status: string | null | undefined): boolean {
    return Boolean(status) && ENTITLING_STATUSES.has(status as string);
}

/** The approved price for a plan and cycle in the current Stripe mode, or null. */
export function checkoutPriceId(plan: PaidPlan, cycle: BillingCycle, env: Env = process.env): string | null {
    const mode = (env.STRIPE_SECRET_KEY || '').includes('_test_') ? 'TEST_' : '';
    return env[`STRIPE_${plan}_${mode}${cycle.toUpperCase()}_PRICE_ID`] || null;
}
