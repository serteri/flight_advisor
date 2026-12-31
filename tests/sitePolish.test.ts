import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import sitemap from '@/app/sitemap';
import { AIRPORTS } from '@/lib/connections/airports';
import { SEAT_MAPS } from '@/lib/seats/layouts';

const urls = sitemap().map((entry) => entry.url);

test('sitemap lists core pages and every airport guide and seat map, once', () => {
    for (const path of ['', '/transfers', '/connections', '/rescue', '/seats', '/privacy', '/terms']) {
        assert.ok(urls.includes(`https://www.flightagent.io${path}`), path || '/');
    }
    for (const a of AIRPORTS) assert.ok(urls.includes(`https://www.flightagent.io/connections/${a.iata.toLowerCase()}`), a.iata);
    for (const a of SEAT_MAPS) assert.ok(urls.includes(`https://www.flightagent.io/seats/${a.slug}`), a.slug);
    // Plus home/pricing/about/blog and posts per language (tests/seo.test.ts).
    assert.ok(urls.length > 7 + AIRPORTS.length + SEAT_MAPS.length);
    assert.equal(new Set(urls).size, urls.length);
});

test('sitemap has no private routes', () => {
    for (const url of urls) assert.doesNotMatch(url, /\/(ops|dashboard|api)(\/|$)/);
});

test('the proxy leaves /sitemap.xml alone (no locale rewrite)', () => {
    assert.ok(readFileSync('proxy.ts', 'utf8').includes(String.raw`|sitemap\\.xml|`));
});

test('the navbar links all modules', () => {
    const navbar = readFileSync('components/Navbar.tsx', 'utf8');
    for (const href of ['/', '/connections', '/rescue', '/seats', '/transfers']) {
        assert.ok(navbar.includes(`href: "${href}"`), href);
    }
});

test('B2B pages have the top bar; the driver link stays chrome-free', () => {
    const page = (p: string) => readFileSync(`app/[locale]/(ops)/${p}/page.tsx`, 'utf8');
    assert.match(page('ops'), /<OpsTopBar active="ops"/);
    assert.match(page('transfers'), /<OpsTopBar active="transfers"/);
    assert.doesNotMatch(page('ops/share/[token]'), /OpsTopBar|Navbar|Footer/);
});

test('legal pages are published and carry the required disclaimers', () => {
    const privacy = readFileSync('app/[locale]/(public)/privacy/page.tsx', 'utf8');
    const terms = readFileSync('app/[locale]/(public)/terms/page.tsx', 'utf8');
    for (const source of [privacy, terms]) assert.doesNotMatch(source, /index: false|placeholder/);
    for (const name of ['Vercel', 'Neon', 'Resend', 'Mailjet', 'Twilio', 'QStash', 'AeroDataBox', 'Google Analytics', 'Stripe']) {
        assert.ok(privacy.includes(name), name);
    }
    for (const text of ['not legal advice', 'EU261', 'UK261', 'SHY', 'Department of Transportation', 'not official minimum connection times', 'non-official baselines']) {
        assert.ok(terms.includes(text), text);
    }
});
