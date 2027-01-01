// schema.org objects. Only what the pages themselves show: no ratings, reviews or
// claims that cannot be checked on the page.

import { SITE_URL } from '@/lib/config/site';
import { localeUrl } from '@/lib/seo/pageMetadata';

export function siteGraph() {
    return {
        '@context': 'https://schema.org',
        '@graph': [
            { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: 'FlightAgent', url: SITE_URL },
            { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: 'FlightAgent', url: SITE_URL, publisher: { '@id': `${SITE_URL}/#organization` }, inLanguage: ['en', 'tr', 'de'] },
        ],
    };
}

export function freeTool(locale: string, path: string, name: string, description: string) {
    return {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name,
        description,
        url: localeUrl(locale, path),
        inLanguage: locale,
        applicationCategory: 'TravelApplication',
        operatingSystem: 'Any',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    };
}

export function breadcrumbs(locale: string, trail: Array<{ name: string; path: string }>) {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: trail.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: localeUrl(locale, item.path) })),
    };
}
