import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { invoiceSubscriptionId, subscriptionPeriodEnd } from '@/lib/billing/stripeFields';

process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_dummy';
process.env.STRIPE_PRO_TEST_MONTHLY_PRICE_ID = 'price_pro_test';

const END = Date.UTC(2027, 1, 1) / 1000;
type Row = Record<string, any>;
let users: Row[] = [];
let current: Row;

const matches = (row: Row, where: Row) => Object.entries(where).every(([key, value]) => row[key] === value);
(globalThis as any).prisma = {
    user: {
        findFirst: async ({ where }: Row) => users.find((row) => matches(row, where)) ?? null,
        findUnique: async ({ where }: Row) => users.find((row) => matches(row, where)) ?? null,
        count: async ({ where }: Row) => users.filter((row) => matches(row, where)).length,
        update: async ({ where, data }: Row) => Object.assign(users.find((row) => row.id === where.id)!, data),
        updateMany: async () => ({ count: 0 }),
    },
};

const subscription = () => ({
    id: 'sub_1',
    customer: 'cus_1',
    status: 'active',
    metadata: {},
    items: { data: [{ price: { id: 'price_pro_test' }, current_period_end: END }] },
});

async function send(type: string, object: Row) {
    const { stripe } = await import('@/lib/stripe');
    (stripe.subscriptions as any).retrieve = async () => current;
    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_test_dummy' });
    const response = await POST(new Request('http://localhost/api/webhooks/stripe', { method: 'POST', body: payload, headers: { 'stripe-signature': signature } }));
    return response.status;
}

const invoice = { id: 'in_1', parent: { subscription_details: { subscription: 'sub_1' } } };

beforeEach(() => {
    current = subscription();
    users = [{ id: 'u1', email: 'a@example.test', stripeSubscriptionId: 'sub_1', stripeCustomerId: 'cus_1' }];
});

test('the renewal date comes from the subscription item, older events still work, and it is never invented', () => {
    assert.equal(subscriptionPeriodEnd(subscription())!.getTime(), END * 1000);
    assert.equal(subscriptionPeriodEnd({ current_period_end: END, items: { data: [{}] } })!.getTime(), END * 1000);
    assert.equal(subscriptionPeriodEnd({ items: { data: [] } }), null);
});

test('the invoice subscription is read from both API shapes', () => {
    assert.equal(invoiceSubscriptionId(invoice), 'sub_1');
    assert.equal(invoiceSubscriptionId({ subscription: 'sub_old' }), 'sub_old');
    assert.equal(invoiceSubscriptionId({ id: 'in_one_off' }), null);
});

test('a paid or failed renewal invoice stores Stripe’s real status and renewal date', async () => {
    assert.equal(await send('invoice.paid', invoice), 200);
    assert.equal(users[0].stripeCurrentPeriodEnd.getTime(), END * 1000);
    assert.equal(users[0].subscriptionPlan, 'PRO');
    current.status = 'past_due';
    assert.equal(await send('invoice.payment_failed', invoice), 200);
    assert.equal(users[0].subscriptionStatus, 'past_due');
});

test('a one-off invoice is accepted and changes nothing', async () => {
    const before = { ...users[0] };
    assert.equal(await send('invoice.paid', { id: 'in_one_off' }), 200);
    assert.deepEqual(users[0], before);
});
