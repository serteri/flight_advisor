import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/config/site';

// Private pages carry noindex instead of a Disallow, which would hide it.
export default function robots(): MetadataRoute.Robots {
    return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${SITE_URL}/sitemap.xml` };
}
