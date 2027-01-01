// /sitemap.xml - public, indexable pages only. Signed-in, B2B tool (/ops),
// driver-link and API routes are deliberately absent.

import type { MetadataRoute } from 'next';
import { AIRPORTS } from '@/lib/connections/airports';
import { SEAT_MAPS } from '@/lib/seats/layouts';
import { getBlogPosts } from '@/app/lib/blog-data';
import { LOCALES, localeUrl } from '@/lib/seo/pageMetadata';

// Translated pages are listed once per language.
const LOCALIZED_PATHS = ['/', '/pricing', '/about', '/blog', '/connections', '/rescue', '/seats', '/tools'];
const CORE_PATHS = ['/transfers', '/privacy', '/terms'];

export default function sitemap(): MetadataRoute.Sitemap {
    const localized = [
        ...LOCALIZED_PATHS,
        ...AIRPORTS.map((a) => `/connections/${a.iata.toLowerCase()}`),
        ...SEAT_MAPS.map((m) => `/seats/${m.slug}`),
    ];
    const posts = LOCALES.flatMap((locale) => getBlogPosts(locale).map((p) => ({ url: localeUrl(locale, `/blog/${p.slug}`) })));
    return [
        ...localized.flatMap((path) => LOCALES.map((locale) => ({ url: localeUrl(locale, path) }))),
        ...CORE_PATHS.map((path) => ({ url: localeUrl('en', path) })),
        ...posts,
    ];
}
