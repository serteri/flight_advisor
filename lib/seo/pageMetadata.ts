// Canonical and language alternates for indexable pages. "en" is never
// prefixed (i18n/routing.ts), so its URLs are the bare ones.

import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/config/site';
import { cardImage } from '@/lib/seo/socialCards';

export const LOCALES = ['en', 'tr', 'de'] as const;

export function localeUrl(locale: string, path: string): string {
    const prefix = locale === 'tr' || locale === 'de' ? `/${locale}` : '';
    const rest = path === '/' ? '' : path;
    return `${SITE_URL}${prefix}${rest}`;
}

export function languageAlternates(path: string): Record<string, string> {
    return { ...Object.fromEntries(LOCALES.map((l) => [l, localeUrl(l, path)])), 'x-default': localeUrl('en', path) };
}

/** For pages whose content is translated: each language is its own canonical. */
export function localizedMetadata(locale: string, path: string, title: string, description: string): Metadata {
    const url = localeUrl(locale, path);
    const image = cardImage(locale, path);
    return {
        title,
        description,
        alternates: { canonical: url, languages: languageAlternates(path) },
        openGraph: { title, description, url, type: 'website', siteName: 'FlightAgent', images: [image] },
        twitter: { card: 'summary_large_image', title, description, images: [image.url] },
    };
}

export const NO_INDEX: Metadata = { robots: { index: false, follow: false } };
