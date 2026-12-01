// /sitemap.xml - public, indexable pages only. Signed-in, B2B tool (/ops),
// driver-link and API routes are deliberately absent.

import type { MetadataRoute } from 'next';
import { AIRPORTS } from '@/lib/connections/airports';
import { SEAT_MAPS } from '@/lib/seats/layouts';
import { SITE_URL } from '@/lib/config/site';

const CORE_PATHS = ['/', '/transfers', '/connections', '/rescue', '/seats', '/privacy', '/terms'];

export default function sitemap(): MetadataRoute.Sitemap {
    const paths = [
        ...CORE_PATHS,
        ...AIRPORTS.map((a) => `/connections/${a.iata.toLowerCase()}`),
        ...SEAT_MAPS.map((m) => `/seats/${m.slug}`),
    ];
    return paths.map((path) => ({ url: path === '/' ? SITE_URL : `${SITE_URL}${path}` }));
}
