import { isMonitoringPublic } from '@/lib/flightData/monitoringAccess';
import { MonitoringOpenProvider } from '@/components/MonitoringOpen';
import type { Metadata } from "next";
import Script from "next/script";
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import SessionProvider from "@/components/SessionProvider";
import BuyNowVariantBootstrap from '@/components/experiment/BuyNowVariantBootstrap';
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import Footer from "@/components/Footer";
import HideOnOpsRoutes, { HideOnSecretUrls } from "@/components/ops/HideOnOpsRoutes";
import { assertRequiredRuntimeEnv } from "@/lib/config/runtimeEnv";
import "../globals.css";
import { GA_MEASUREMENT_ID } from "@/lib/analytics/ga";
import { SITE_URL } from "@/lib/config/site";
import { JsonLd } from "@/components/seo/JsonLd";
import { cardImage } from "@/lib/seo/socialCards";
import { siteGraph } from "@/lib/seo/structuredData";

const GA_ID = GA_MEASUREMENT_ID;

assertRequiredRuntimeEnv('layout');

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    // Search Console "HTML tag" ownership check; absent until the value is set.
    verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
    // For pages without their own preview; localizedMetadata() sets a matching one.
    openGraph: { siteName: 'FlightAgent', type: 'website', images: [cardImage('en', '/')] },
    twitter: { card: 'summary_large_image', images: [cardImage('en', '/').url] },
    title: {
        default: "FlightAgent — Flight Monitoring & EU261 Compensation",
        template: "%s | FlightAgent",
    },
    description: isMonitoringPublic()
        ? "Get email alerts when a booked flight is delayed or cancelled, and check EU261 and UK261 compensation eligibility."
        : "Free flight tools: connection check, disruption help, seat maps and EU261/UK261 guidance.",
};

export function generateStaticParams() {
    return routing.locales.map((locale) => ({ locale }));
}

export default async function RootLayout({
    children,
    params
}: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
}) {
    const { locale } = await params;
    setRequestLocale(locale);
    const messages = await getMessages();

    return (
        <html lang={locale} suppressHydrationWarning>
            {/* ── Google Analytics 4 + Consent Mode v2 ── */}
            {/* Nothing is requested from Google until the visitor accepts analytics:
                   this only defines a loader, and runs it for a stored acceptance. */}
            <Script id="gtag-init" strategy="afterInteractive">
                {`
                  window.faLoadAnalytics = function () {
                    if (window.gtag) return;
                    window.dataLayer = window.dataLayer || [];
                    window.gtag = function () { window.dataLayer.push(arguments); };
                    gtag('js', new Date());

                    gtag('consent', 'default', {
                      analytics_storage:    'granted',
                      ad_storage:           'denied',
                      ad_user_data:         'denied',
                      ad_personalization:   'denied',
                    });

                    // Driver links, shared itineraries and the sign-in confirm page carry a secret in the
                    // URL: never report them.
                    if (location.pathname.indexOf('/ops/share/') === -1 && location.pathname.indexOf('/confirm-login') === -1 && location.pathname.indexOf('/share/') === -1) {
                      gtag('config', '${GA_ID}');
                      var script = document.createElement('script');
                      script.async = true;
                      script.src = 'https://www.googletagmanager.com/gtag/js?id=${GA_ID}';
                      document.head.appendChild(script);
                    }
                  };

                  try {
                    if (localStorage.getItem('fa_consent_analytics') === 'granted') window.faLoadAnalytics();
                  } catch (e) {}
                `}
            </Script>

            <body className="antialiased bg-[#fafafa] text-slate-900" suppressHydrationWarning>
                <JsonLd data={siteGraph()} />
                <SessionProvider>
                    <NextIntlClientProvider messages={messages}>
                    <MonitoringOpenProvider open={isMonitoringPublic()}>
                        <HideOnSecretUrls><BuyNowVariantBootstrap /></HideOnSecretUrls>
                        <div className="flex min-h-screen flex-col">
                            <div className="flex-1">{children}</div>
                            <HideOnOpsRoutes><Footer /></HideOnOpsRoutes>
                        </div>
                    </MonitoringOpenProvider>
                </NextIntlClientProvider>
                </SessionProvider>

                {/* Restores prior consent + shows banner for first-time visitors */}
                <HideOnSecretUrls><AnalyticsProvider /></HideOnSecretUrls>
            </body>
        </html>
    );
}
