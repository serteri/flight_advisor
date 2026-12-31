import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// With referrer "no-referrer" a browser posts the confirm form with
// "Origin: null", and the cross-site guard in /api/auth/verify refuses it.
test('the confirm page lets the browser send its real origin', () => {
    const page = readFileSync('app/[locale]/(public)/confirm-login/page.tsx', 'utf8');
    assert.match(page, /referrer: 'same-origin'/);
    assert.doesNotMatch(page, /referrer: 'no-referrer'/);
});

test('the guard still refuses foreign and opaque origins', () => {
    const route = readFileSync('app/api/auth/verify/route.ts', 'utf8');
    assert.match(route, /if \(origin && origin !== url\.origin\)/);
});
