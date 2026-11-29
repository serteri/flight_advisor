import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { safeRedirectPath } from '@/lib/auth/safeRedirect';
import { isListedAdminEmail } from '@/lib/auth/adminEmails';
import { isInboundEmailEnabled } from '@/lib/featureFlags';

test('redirect targets must stay on this site', () => {
    for (const bad of ['//evil.test', '/\\evil.test', '/\t/evil.test', '/\n/evil.test', 'https://evil.test', 'evil', '', null, undefined]) {
        assert.equal(safeRedirectPath(bad, '/safe'), '/safe', JSON.stringify(bad));
    }
    for (const good of ['/', '/dashboard', '/tr/dashboard/guardian/abc?x=1#y']) {
        assert.equal(safeRedirectPath(good, '/safe'), good);
    }
});

test('every post-login redirect uses the shared check', () => {
    for (const file of ['proxy.ts', 'app/api/auth/verify/route.ts', 'app/[locale]/(auth)/login/page.tsx']) {
        assert.match(readFileSync(file, 'utf8'), /safeRedirectPath\(/, file);
    }
});

test('password signup stays disabled', () => {
    assert.equal(existsSync('app/actions/register.ts'), false);
    assert.doesNotMatch(readFileSync('app/[locale]/(auth)/register/page.tsx', 'utf8'), /type="password"|bcrypt|user\.create/);
});

test('Google sign-in requires a verified address', () => {
    assert.match(readFileSync('lib/auth.ts', 'utf8'), /profile\?\.email_verified === true/);
});

test('admin allow-list rejects look-alike capitalisation', () => {
    assert.equal(isListedAdminEmail('boss@example.com', 'Boss@Example.com'), true);
    assert.equal(isListedAdminEmail('Boss@example.com', 'boss@example.com'), false);
});

test('inbound email is off unless explicitly enabled, and checked before reading the body', () => {
    const saved = process.env.INBOUND_EMAIL_ENABLED;
    delete process.env.INBOUND_EMAIL_ENABLED;
    assert.equal(isInboundEmailEnabled(), false);
    if (saved !== undefined) process.env.INBOUND_EMAIL_ENABLED = saved;
    const route = readFileSync('app/api/inbound/route.ts', 'utf8');
    assert.ok(route.indexOf('if (!isInboundEmailEnabled())') < route.indexOf('await request.text()'));
});
