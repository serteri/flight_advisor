import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sitemap from '../app/sitemap';

const read = (path: string) => readFileSync(path, 'utf8');

test('the navigation button only leads to the tracking form while monitoring is open', () => {
    const navbar = read('components/Navbar.tsx');
    assert.match(navbar, /monitoringOpen \? \{ href: '\/#track'/);
    assert.match(navbar, /href: '\/tools', label: tNav\('exploreTools'\)/);
    assert.equal(navbar.match(/\/#track/g)?.length, 1, 'no other hard-coded tracking link');
});

test('other tracking links depend on monitoring being open', () => {
    assert.match(read('components/RelatedTools.tsx'), /monitoringOpen \|\| tool !== 'track'/);
    assert.match(read('components/connections/ConnectionCalculator.tsx'), /\{monitoringOpen && \(/);
    assert.match(read('app/[locale]/(public)/page.tsx'), /label !== "track" && label !== "trips"/);
});

test('the tools page exists in all three languages', () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const path of ['/tools', '/tr/tools', '/de/tools']) assert.ok(urls.some((url) => url.endsWith(path)), path);
    for (const l of ['en', 'tr', 'de']) {
        const messages = JSON.parse(read(`messages/${l}.json`));
        assert.ok(messages.Closed.toolsTitle && messages.Navbar.exploreTools, l);
    }
});
