import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

// Shared itineraries: the URL is the secret. Keep it out of search results and
// Referer headers.
const PRIVATE_LINK_HEADERS = [
    { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
];

const nextConfig = {
    async headers() {
        return ['/share/:path*', '/:locale(en|tr|de)/share/:path*'].map((source) => ({ source, headers: PRIVATE_LINK_HEADERS }));
    },
};

export default withNextIntl(nextConfig);