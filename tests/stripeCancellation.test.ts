import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// The real webhook route with real Stripe signature checks. Only the database
// and the two Stripe lookups are stand-ins; nothing leaves the machine.
process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_dummy';
process.env.STRIPE_PRO_TEST_MONTHLY_PRICE_ID = 'price_pro_test';

type Row = Record<string, any>;
let users: Row[] = [];
let current: Record<string, Row> = {};

const matches = (row: Row, where: Row) => Object.entries(where).every(([key, value]) => row[key] === value);
(globalThis as any).prisma = {
    user: {
        updateMany: async ({ where, data }: Row) => {
            const hit = users.filter((row) => matches(row, where));
            hit.forEach((row) => Object.assign(row, data));
            return { count: hit.length };
        },
        count: async ({ where }: Row) => users.filter((row) => matches(row, where)).length,
        findFirst: async () => users[0] ?? null,
        update: async ({ where, data }: Row) => Object.assign(users.find((row) => row.id === where.id)!, data),
        create: async () => assert.fail('a webhook must not create a user here'),
    },
};

const subscription = (status: string) => ({
    id: 'sub_1',
    object: 'subscription',
    customer: 'cus_1',
    status,
    metadata: {},
    items: { data: [{ price: { id: 'price_pro_test' } }] },
});

const paidUser = (): Row => ({
    id: 'u1',
    email: 'paid@example.test',
    stripeSubscriptionId: 'sub_1',
    subscriptionStatus: 'active',
    subscriptionPlan: 'PRO',
    plan: 'PRO',
    isPremium: true,
});

async function load() {
    const { stripe } = await import('@/lib/stripe');
    (stripe.subscriptions as any).retrieve = async (id: string) => current[id];
    (stripe.customers as any).retrieve = async () => ({ email: 'paid@example.test', name: 'Paid' });
    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const send = async (type: string, status: string, id = 'evt_1', secret = 'whsec_test_dummy') => {
        const payload = JSON.stringify({ id, object: 'event', type, data: { object: subscription(status) } });
        const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
        const response = await POST(new Request('http://localhost/api/webhooks/stripe', { method: 'POST', body: payload, headers: { 'stripe-signature': signature } }));
        return response.status;
    };
    return send;
}

const assertNoPaidAccess = () => {
    assert.equal(users[0].isPremium, false);
    assert.equal(users[0].subscriptionPlan, 'FREE');
    assert.equal(users[0].plan, 'FREE');
};

beforeEach(() => {
    users = [paidUser()];
    current = { sub_1: subscription('canceled') };
});

test('cancelling an active paid subscription removes paid access', async () => {
    const send = await load();
    assert.equal(await send('customer.subscription.deleted', 'canceled'), 200);
    assertNoPaidAccess();
    assert.equal(users[0].subscriptionStatus, 'canceled');
});

test('a repeated cancellation changes nothing further', async () => {
    const send = await load();
    await send('customer.subscription.deleted', 'canceled');
    const after = { ...users[0] };
    assert.equal(await send('customer.subscription.deleted', 'canceled'), 200);
    assert.deepEqual(users[0], after);
});

test('a late or repeated event cannot give access back after cancellation', async () => {
    const send = await load();
    await send('customer.subscription.deleted', 'canceled');
    for (const type of ['customer.subscription.created', 'customer.subscription.updated']) {
        // The event still carries the old status; Stripe's current one decides.
        assert.equal(await send(type, 'active'), 200);
        assertNoPaidAccess();
    }
});

test('a paying subscription that becomes unpaid or paused loses access, and regains it on payment', async () => {
    const send = await load();
    for (const status of ['unpaid', 'paused', 'canceled']) {
        users = [paidUser()];
        current.sub_1 = subscription(status);
        assert.equal(await send('customer.subscription.updated', status), 200);
        assertNoPaidAccess();
        assert.equal(users[0].subscriptionStatus, status);
    }
    current.sub_1 = subscription('active');
    assert.equal(await send('customer.subscription.updated', 'active'), 200);
    assert.equal(users[0].subscriptionPlan, 'PRO');
    assert.equal(users[0].isPremium, true);
});

test('updates for a subscription no account holds are ignored', async () => {
    const send = await load();
    users[0].stripeSubscriptionId = 'sub_newer';
    for (const status of ['canceled', 'active']) {
        current.sub_1 = subscription(status);
        assert.equal(await send('customer.subscription.updated', status), 200);
        assert.deepEqual(users[0], { ...paidUser(), stripeSubscriptionId: 'sub_newer' });
    }
});

test('a bad or missing signature is rejected and changes nothing', async () => {
    const send = await load();
    assert.equal(await send('customer.subscription.deleted', 'canceled', 'evt_1', 'whsec_wrong'), 400);
    const { POST } = await import('@/app/api/webhooks/stripe/route');
    assert.equal((await POST(new Request('http://localhost/x', { method: 'POST', body: '{}' }))).status, 400);
    assert.deepEqual(users[0], paidUser());
});
