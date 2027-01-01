import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

// Pages whose URL carries a secret load nothing from other sites. This stops the
// analytics script the CDN injects (and remote fonts) from running or reporting
// there. 'unsafe-eval' is needed by the development server only.
const SELF_ONLY = {
    key: 'Content-Security-Policy',
    value: [
        "default-src 'self'",
        `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "font-src 'self' data:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "frame-ancestors 'none'",
    ].join('; '),
};

// Shared itineraries and driver links: also keep them out of search results and
// Referer headers. The sign-in confirm page sets its own referrer policy
// ('no-referrer' would break its form), so it gets the content policy only.
const NO_INDEX_NO_REFERRER = [
    { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
];
const PRIVATE_LINKS = [
    { path: '/share/:path*', headers: [SELF_ONLY, ...NO_INDEX_NO_REFERRER] },
    { path: '/ops/share/:path*', headers: [SELF_ONLY, ...NO_INDEX_NO_REFERRER] },
    { path: '/confirm-login', headers: [SELF_ONLY] },
];

const nextConfig = {
    async headers() {
        return PRIVATE_LINKS.flatMap(({ path, headers }) =>
            [path, `/:locale(en|tr|de)${path}`].map((source) => ({ source, headers })),
        );
    },
};

export default withNextIntl(nextConfig);