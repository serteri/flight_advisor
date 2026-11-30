import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { isDriverLinkPath } from '@/components/ops/HideOnOpsRoutes';

test('driver link paths are recognised in every locale form', () => {
    for (const path of ['/ops/share/abc', '/en/ops/share/abc', '/tr/ops/share/abc', '/de/ops/share/abc']) {
        assert.equal(isDriverLinkPath(path), true, path);
    }
    for (const path of ['/', '/ops', '/transfers', '/dashboard/guardian']) {
        assert.equal(isDriverLinkPath(path), false, path);
    }
});

test('the root layout sends no analytics from a driver link', () => {
    const layout = readFileSync('app/[locale]/layout.tsx', 'utf8');
    assert.match(layout, /indexOf\('\/ops\/share\/'\) === -1\) \{\s+gtag\('config'/);
    assert.equal(layout.match(/gtag\('config'/g)?.length, 1);
    assert.match(layout, /<HideOnDriverLink><AnalyticsProvider \/><\/HideOnDriverLink>/);
});
