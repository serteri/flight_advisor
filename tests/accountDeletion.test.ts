import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cancelSubscriptionForDeletion, deleteAccountData } from '@/lib/account/deleteAccount';

const stripeError = (code: string) => Object.assign(new Error(code), { code });

test('a subscription Stripe no longer has does not block deletion', async () => {
    await cancelSubscriptionForDeletion('sub_gone', async () => { throw stripeError('resource_missing'); });
});

test('any other cancellation failure keeps the account, so billing is not orphaned', async () => {
    await assert.rejects(cancelSubscriptionForDeletion('sub_live', async () => { throw stripeError('api_connection_error'); }));
});

test('without a subscription Stripe is not called', async () => {
    await cancelSubscriptionForDeletion(null, async () => assert.fail('called'));
});

test('personal data outside the cascades is removed with the account, in one transaction', async () => {
    const calls: string[] = [];
    const model = (name: string) => ({ deleteMany: () => calls.push(name), delete: () => calls.push(name) });
    const db = {
        claimRequest: model('claimRequest'), alertEvent: model('alertEvent'), userPreference: model('userPreference'),
        searchHistory: model('searchHistory'), loginToken: model('loginToken'), lead: model('lead'), user: model('user'),
        $transaction: async (ops: unknown[]) => assert.equal(ops.length, 7),
    };
    await deleteAccountData(db, { id: 'u1', email: 'a@example.test' });
    assert.equal(calls.at(-1), 'user');
});

test('the delete route recognises email-link sessions and clears their cookie', () => {
    const route = readFileSync('app/api/user/account/route.ts', 'utf8');
    assert.match(route, /getCurrentUserId/);
    assert.match(route, /cookies\.delete\(AUTH_SESSION_COOKIE\)/);
});
