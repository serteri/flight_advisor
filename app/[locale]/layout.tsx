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

const GA_ID = GA_MEASUREMENT_ID;

assertRequiredRuntimeEnv('layout');

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    // Search Console "HTML tag" ownership check; absent until the value is set.
    verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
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
            {/* 1. Load the gtag.js library */}
            <Script
                src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
                strategy="afterInteractive"
            />
            {/* 2. Initialise dataLayer, set Consent Mode v2 defaults, then config.
                   analytics_storage starts as 'denied' — only upgraded after
                   explicit user consent via ConsentBannerWrapper. */}
            <Script id="gtag-init" strategy="afterInteractive">
                {`
                  window.dataLayer = window.dataLayer || [];
                  function gtag(){dataLayer.push(arguments);}
                  gtag('js', new Date());

                  var choice = null;
                  try { choice = localStorage.getItem('fa_consent_analytics'); } catch (e) {}

                  gtag('consent', 'default', {
                    analytics_storage:    choice === 'granted' ? 'granted' : 'denied',
                    ad_storage:           'denied',
                    ad_user_data:         'denied',
                    ad_personalization:   'denied',
                    wait_for_update:      500,
                  });

                  // Driver links and the sign-in confirm page carry a secret in the
                  // URL: never report them.
                  if (location.pathname.indexOf('/ops/share/') === -1 && location.pathname.indexOf('/confirm-login') === -1) {
                    gtag('config', '${GA_ID}');
                  }
                `}
            </Script>

            <body className="antialiased bg-[#fafafa] text-slate-900" suppressHydrationWarning>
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
