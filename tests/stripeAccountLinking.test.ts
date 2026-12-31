import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// A Stripe customer can change the email on their own billing record. That must
// never move a subscription onto, or take over, somebody else's account.
process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_dummy';
process.env.STRIPE_PRO_TEST_MONTHLY_PRICE_ID = 'price_pro_test';

type Row = Record<string, any>;
let users: Row[] = [];
let metadata: Row;

const matches = (row: Row, where: Row) =>
    Object.entries(where).every(([key, value]: [string, any]) =>
        value && typeof value === 'object' ? row[key]?.toLowerCase() === value.equals.toLowerCase() : row[key] === value,
    );
(globalThis as any).prisma = {
    user: {
        findFirst: async ({ where }: Row) => users.find((row) => matches(row, where)) ?? null,
        findUnique: async ({ where }: Row) => users.find((row) => matches(row, where)) ?? null,
        update: async ({ where, data }: Row) => Object.assign(users.find((row) => row.id === where.id)!, data),
        create: async () => assert.fail('a webhook must not create an account'),
        count: async () => 0,
        updateMany: async () => ({ count: 0 }),
    },
};

async function sendCreated() {
    const { stripe } = await import('@/lib/stripe');
    const current = {
        id: 'sub_new',
        customer: 'cus_attacker',
        status: 'active',
        metadata,
        items: { data: [{ price: { id: 'price_pro_test' } }] },
    };
    (stripe.subscriptions as any).retrieve = async () => current;
    (stripe.customers as any).retrieve = async () => ({ email: 'victim@example.test' });
    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type: 'customer.subscription.created', data: { object: current } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: 'whsec_test_dummy' });
    const response = await POST(new Request('http://localhost/api/webhooks/stripe', { method: 'POST', body: payload, headers: { 'stripe-signature': signature } }));
    return response.status;
}

const victim = () => ({ id: 'victim', email: 'victim@example.test', stripeCustomerId: 'cus_victim' });

beforeEach(() => {
    metadata = {};
    users = [victim(), { id: 'attacker', email: 'attacker@example.test', stripeCustomerId: 'cus_attacker' }];
});

test('the account named at checkout wins over the customer email', async () => {
    metadata = { userId: 'attacker' };
    assert.equal(await sendCreated(), 200);
    assert.deepEqual(users[0], victim());
    assert.equal(users[1].stripeSubscriptionId, 'sub_new');
});

test('without it, the Stripe customer id wins over the email', async () => {
    assert.equal(await sendCreated(), 200);
    assert.deepEqual(users[0], victim());
    assert.equal(users[1].stripeSubscriptionId, 'sub_new');
});

test('an email never takes over an account tied to another customer', async () => {
    users = [victim()];
    assert.equal(await sendCreated(), 500);
    assert.deepEqual(users[0], victim());
});

test('an email still links an account that has no Stripe customer yet', async () => {
    users = [{ id: 'victim', email: 'Victim@example.test', stripeCustomerId: null }];
    assert.equal(await sendCreated(), 200);
    assert.equal(users[0].stripeSubscriptionId, 'sub_new');
});
