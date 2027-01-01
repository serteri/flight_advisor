import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POST } from '@/app/api/auth/verify/route';

// With referrer "no-referrer" a browser posts the confirm form with
// "Origin: null". "strict-origin" sends the real origin and never the token.
test('the confirm page sends its origin but never the token as referrer', () => {
    const page = readFileSync('app/[locale]/(public)/confirm-login/page.tsx', 'utf8');
    assert.match(page, /referrer: 'strict-origin'/);
});

// The CSRF guard returns before any database or cookie access.
for (const origin of ['null', 'https://evil.example', 'https://flightagent.io.evil.example', 'http://www.flightagent.io']) {
    test(`a confirm POST with Origin ${origin} is refused`, async () => {
        const res = await POST(new Request('https://www.flightagent.io/api/auth/verify', {
            method: 'POST',
            headers: { origin, 'content-type': 'application/x-www-form-urlencoded' },
            body: 'token=any-token',
        }));
        assert.equal(res.status, 303);
        assert.equal(res.headers.get('location'), 'https://www.flightagent.io/magic-login?error=verify_failed');
        assert.equal(res.headers.get('set-cookie'), null);
    });
}
