// /sitemap.xml - public, indexable pages only. Signed-in, B2B tool (/ops),
// driver-link and API routes are deliberately absent.

import type { MetadataRoute } from 'next';
import { AIRPORTS } from '@/lib/connections/airports';
import { SEAT_MAPS } from '@/lib/seats/layouts';
import { getBlogPosts } from '@/app/lib/blog-data';
import { LOCALES, localeUrl } from '@/lib/seo/pageMetadata';

// Translated pages are listed once per language.
const LOCALIZED_PATHS = ['/', '/pricing', '/about', '/blog'];
const CORE_PATHS = ['/transfers', '/connections', '/rescue', '/seats', '/privacy', '/terms'];

export default function sitemap(): MetadataRoute.Sitemap {
    const paths = [
        ...CORE_PATHS,
        ...AIRPORTS.map((a) => `/connections/${a.iata.toLowerCase()}`),
        ...SEAT_MAPS.map((m) => `/seats/${m.slug}`),
    ];
    const posts = LOCALES.flatMap((locale) => getBlogPosts(locale).map((p) => ({ url: localeUrl(locale, `/blog/${p.slug}`) })));
    return [
        ...LOCALIZED_PATHS.flatMap((path) => LOCALES.map((locale) => ({ url: localeUrl(locale, path) }))),
        ...paths.map((path) => ({ url: localeUrl('en', path) })),
        ...posts,
    ];
}
