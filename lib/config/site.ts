/** Canonical public origin, used for sitemap and canonical links. */
export const SITE_URL = 'https://www.flightagent.io';

/**
 * Public contact address shown on /privacy and /terms. NEXT_PUBLIC_SUPPORT_EMAIL
 * is read at build time. While unset, the pages show a clearly marked placeholder.
 */
export const SUPPORT_EMAIL: string | null = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null;
