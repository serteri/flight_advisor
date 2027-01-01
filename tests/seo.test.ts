import { test } from 'node:test';
import assert from 'node:assert/strict';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

test('sitemap URLs are unique, on the canonical host and never /en', () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(new Set(urls).size, urls.length);
    for (const url of urls) {
        assert.ok(url.startsWith('https://www.flightagent.io'), url);
        assert.doesNotMatch(url, /\/en(\/|$)|\/(dashboard|login|register|trip|api)(\/|$)/);
    }
    assert.ok(urls.includes('https://www.flightagent.io/tr/pricing'));
});

test('each language of a translated page is its own canonical with all alternates', () => {
    const { alternates } = localizedMetadata('tr', '/pricing', 't', 'd');
    assert.equal(alternates!.canonical, 'https://www.flightagent.io/tr/pricing');
    assert.deepEqual(alternates!.languages, {
        en: 'https://www.flightagent.io/pricing',
        tr: 'https://www.flightagent.io/tr/pricing',
        de: 'https://www.flightagent.io/de/pricing',
        'x-default': 'https://www.flightagent.io/pricing',
    });
    assert.equal(localizedMetadata('en', '/', 't', 'd').alternates!.canonical, 'https://www.flightagent.io');
});

test('robots points at the sitemap', () => {
    assert.equal(robots().sitemap, 'https://www.flightagent.io/sitemap.xml');
});
