import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localizedMetadata } from '../lib/seo/pageMetadata';
import { cardFor } from '../lib/seo/socialCards';
import { breadcrumbs, freeTool } from '../lib/seo/structuredData';

test('every localized page gets a preview image in its language', () => {
    const meta = localizedMetadata('tr', '/seats/qantas-boeing-787-9', 'T', 'D') as any;
    assert.equal(meta.openGraph.images[0].url, '/og/seats-tr.png');
    assert.deepEqual(meta.twitter.images, ['/og/seats-tr.png']);
    assert.equal(cardFor('/seatsale'), 'default');
    assert.equal(cardFor('/connections'), 'connections');
});

test('the locale proxy leaves the preview images alone', () => {
    assert.match(readFileSync('proxy.ts', 'utf8'), /airlines\|og\/\|/);
});

test('structured data uses the canonical URLs and claims no ratings', () => {
    const trail = breadcrumbs('de', [{ name: 'A', path: '/' }, { name: 'B', path: '/seats' }]);
    assert.deepEqual(trail.itemListElement.map((i) => i.item), ['https://www.flightagent.io/de', 'https://www.flightagent.io/de/seats']);
    assert.doesNotMatch(JSON.stringify(freeTool('en', '/rescue', 'n', 'd')), /aggregateRating|"review/i);
});
