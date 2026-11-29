import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import { safeRedirectPath } from '@/lib/auth/safeRedirect';
import { isListedAdminEmail } from '@/lib/auth/adminEmails';
import { loginEmailCandidates, normalizeEmail } from '@/lib/auth/normalizeEmail';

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

test('the inbound webhook and the exec bridge stay removed', () => {
    assert.equal(existsSync('app/api/inbound/route.ts'), false);
    assert.equal(existsSync('bridge-server.js'), false);
});

test('Google sign-in never links to an existing account by email alone', () => {
    assert.doesNotMatch(readFileSync('lib/auth.ts', 'utf8'), /allowDangerousEmailAccountLinking/);
});

test('password login normalizes the address; admin addresses get no as-typed fallback', () => {
    const isAdmin = (e: string) => e === 'boss@example.com';
    assert.equal(normalizeEmail('  Ann@Example.COM '), 'ann@example.com');
    assert.deepEqual(loginEmailCandidates(' ann@example.com ', isAdmin), ['ann@example.com']);
    assert.deepEqual(loginEmailCandidates('Ann@Example.com', isAdmin), ['ann@example.com', 'Ann@Example.com']);
    assert.deepEqual(loginEmailCandidates('Boss@Example.com', isAdmin), ['boss@example.com']);
});
