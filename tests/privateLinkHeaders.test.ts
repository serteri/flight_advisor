import { test } from 'node:test';
import assert from 'node:assert/strict';

test('pages with a secret in the URL may load nothing from other sites', async () => {
    const { default: config } = await import('../next.config.mjs');
    const rules = await (config as any).headers();
    const policy = (source: string) =>
        rules.find((r: any) => r.source === source)?.headers.find((h: any) => h.key === 'Content-Security-Policy')?.value as string | undefined;
    for (const path of ['/share/:path*', '/ops/share/:path*', '/confirm-login']) {
        for (const source of [path, `/:locale(en|tr|de)${path}`]) {
            const value = policy(source);
            assert.ok(value, source);
            assert.match(value, /default-src 'self'/);
            assert.match(value, /connect-src 'self';/);
            assert.doesNotMatch(value, /https?:|\*/, `${source} allows another site`);
        }
    }
    const confirm = rules.find((r: any) => r.source === '/confirm-login').headers;
    assert.ok(!confirm.some((h: any) => h.key === 'Referrer-Policy'), 'no-referrer would break the sign-in form');
});
