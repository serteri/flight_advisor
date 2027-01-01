import NextAuth from "next-auth";
import authConfig from "@/auth.config";
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_SESSION_COOKIE, verifySessionCookieValue } from '@/lib/auth/magicLinkSession';
import { safeRedirectPath } from '@/lib/auth/safeRedirect';
import { canEnterDashboard } from '@/lib/auth/dashboardAccess';
import { getMissingRequiredEnv } from '@/lib/config/runtimeEnv';

const { auth } = NextAuth(authConfig);

// Signature-checked, not just present. A missing secret counts as no session.
function hasValidMagicLinkSession(req: NextRequest): boolean {
    try {
        return verifySessionCookieValue(req.cookies.get(AUTH_SESSION_COOKIE)?.value) !== null;
    } catch {
        return false;
    }
}

// Only these locales ever appear as a URL prefix. "en" (the default) never
// does — it's the bare, unprefixed path.
const PREFIXED_LOCALES = ['tr', 'de'] as const;
type PrefixedLocale = (typeof PREFIXED_LOCALES)[number];

function apiBypass(req: NextRequest) {
    const pathname = req.nextUrl.pathname;

    if (pathname.startsWith('/api/')) {
        return NextResponse.next();
    }

    return null;
}

// Detects an explicit /tr or /de prefix. Anything else (including "/" and
// "/en...") is treated as the default locale and is never redirected.
function matchPrefixedLocale(pathname: string): PrefixedLocale | null {
    for (const locale of PREFIXED_LOCALES) {
        if (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) {
            return locale;
        }
    }
    return null;
}

// next-auth's `auth()` wrapper resolves `req.nextUrl`'s origin from
// NEXTAUTH_URL/trustHost internals, which doesn't necessarily match the
// domain the visitor actually requested (e.g. it can collapse
// www.flightagent.io down to flightagent.io). Building redirect targets
// from that origin fights with a www<->apex domain redirect and loops
// forever. Always derive the origin from the real request headers instead.
function getRequestOrigin(req: NextRequest) {
    const host =
        req.headers.get('x-forwarded-host') ||
        req.headers.get('host') ||
        req.nextUrl.host;
    const protocol = req.headers.get('x-forwarded-proto')
        ? `${req.headers.get('x-forwarded-proto')}:`
        : req.nextUrl.protocol;
    return `${protocol}//${host}`;
}

// @ts-ignore
export default auth((req) => {
    // Runtime fail-fast for EVERY request, including prerendered static pages
    // (the layout check never runs for those) and API routes. The proxy never
    // runs during next build, so the build itself is unaffected.
    const missingEnv = getMissingRequiredEnv();
    if (missingEnv.length > 0) {
        console.error(`[Startup Fail-Fast:proxy] Missing required runtime env vars: ${missingEnv.join(', ')} — ${req.method} ${req.nextUrl.pathname} → 500`);
        return new NextResponse('Service unavailable: server configuration is incomplete.', { status: 500 });
    }

    const apiBypassResult = apiBypass(req as NextRequest);
    if (apiBypassResult !== null) {
        return apiBypassResult;
    }

    const pathname = req.nextUrl.pathname;
    const origin = getRequestOrigin(req as NextRequest);

    // Loop guard: an explicit "/en" prefix is legacy/bookmarked. Strip it
    // with a single redirect and never re-add it — this path never reaches
    // the rewrite logic below, so it can't bounce back and forth.
    if (pathname === '/en' || pathname.startsWith('/en/')) {
        const url = new URL(pathname.slice(3) || '/', origin);
        url.search = req.nextUrl.search;
        return NextResponse.redirect(url);
    }

    const explicitLocale = matchPrefixedLocale(pathname);
    const localePrefix = explicitLocale ? `/${explicitLocale}` : '';

    const isLoggedIn = !!req.auth;
    const isDashboard = pathname.includes('/dashboard');
    const isLogin = pathname === '/login' || pathname === '/tr/login' || pathname === '/de/login';

    if (isDashboard && !canEnterDashboard({
        pathname,
        hasNextAuthSession: isLoggedIn,
        hasValidMagicLinkSession: hasValidMagicLinkSession(req as NextRequest),
    })) {
        const loginUrl = new URL(`${localePrefix}/login`, origin);
        if (req.nextUrl.search) loginUrl.search = req.nextUrl.search;
        return NextResponse.redirect(loginUrl);
    }

    if (isLogin && isLoggedIn) {
        const callbackUrl = req.nextUrl.searchParams.get('callbackUrl');
        const target = safeRedirectPath(callbackUrl, '');
        if (target) {
            return NextResponse.redirect(new URL(target, origin));
        }

        const dashboardUrl = new URL(`${localePrefix}/dashboard`, origin);
        return NextResponse.redirect(dashboardUrl);
    }

    // Only /tr and /de are checked for a locale prefix. Everything else
    // (including bare "/") is the default locale: rewrite internally to
    // /en/... so the [locale] route segment resolves, without ever
    // changing the visible URL or issuing a redirect.
    //
    // Built from `origin` (the real request host via headers), not
    // `req.nextUrl`: next-auth's `auth()` wrapper resolves `req.nextUrl`'s
    // origin from NEXTAUTH_URL, ignoring the actual incoming Host header
    // entirely (confirmed: req.nextUrl.href stays NEXTAUTH_URL's origin no
    // matter what Host is sent). A rewrite target on the wrong origin is
    // what fights with the www<->apex domain redirect and loops forever.
    // next-intl reads the language from this header. Without it, server
    // components that render before setRequestLocale() fall back to English.
    const headers = new Headers(req.headers);
    headers.set('X-NEXT-INTL-LOCALE', explicitLocale ?? 'en');
    const response = explicitLocale
        ? NextResponse.next({ request: { headers } })
        : NextResponse.rewrite(new URL(`/en${pathname}${req.nextUrl.search}`, origin), { request: { headers } });

    // @ts-ignore
    const cfCity = req.cf?.city || null;
    // @ts-ignore
    const cfCountry = req.cf?.country || null;

    if (cfCity) response.headers.set('x-geo-city', cfCity);
    if (cfCountry) response.headers.set('x-geo-country', cfCountry);

    return response;
});

export const config = {
    matcher: [
        // /api is included so the env fail-fast above covers API routes too;
        // apiBypass() passes them through untouched otherwise.
        '/((?!_next/static|_next/image|favicon.ico|sitemap\\.xml|robots\\.txt|airlines|og/|\.well-known).*)'
    ]
};
