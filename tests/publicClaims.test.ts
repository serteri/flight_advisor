import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getBlogPosts } from '@/app/lib/blog-data';

test('blog posts carry no invented authors and no proof claims', () => {
    const source = readFileSync('app/lib/blog-data.ts', 'utf8');
    assert.doesNotMatch(source, /randomuser\.me|Sarah Jenkins|James Mitchell|Elif Yilmaz/);
    for (const locale of ['en', 'tr', 'de'] as const) {
        for (const post of getBlogPosts(locale)) {
            assert.doesNotMatch(`${post.title} ${post.seoTitle ?? ''}`, /100 ?%|%100|proven|guaranteed/i, post.slug);
        }
    }
});

test('the blog no longer advertises itinerary scoring', () => {
    for (const locale of ['en', 'tr', 'de']) {
        const { BlogPage } = JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'));
        assert.doesNotMatch(JSON.stringify(BlogPage), /score|skor|bewert|advisor/i, locale);
    }
});

test('no page still says only the first flight of a booking is monitored', () => {
    const files = ['app/lib/blog-data.ts', 'messages/en.json', 'messages/tr.json', 'messages/de.json'];
    for (const file of files) {
        assert.doesNotMatch(readFileSync(file, 'utf8'), /only the first flight of a booking|yalnizca rezervasyonun|yalnızca rezervasyonun|ersten Flug einer Buchung/, file);
    }
});
