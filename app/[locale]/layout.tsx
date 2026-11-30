import type { Metadata } from "next";
import Script from "next/script";
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import SessionProvider from "@/components/SessionProvider";
import BuyNowVariantBootstrap from '@/components/experiment/BuyNowVariantBootstrap';
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import Footer from "@/components/Footer";
import { ConsumerChrome } from "@/components/transfers/ConsumerChrome";
import { assertRequiredRuntimeEnv } from "@/lib/config/runtimeEnv";
import "../globals.css";
import { GA_MEASUREMENT_ID } from "@/lib/analytics/ga";

const GA_ID = GA_MEASUREMENT_ID;

assertRequiredRuntimeEnv('layout');

export const metadata: Metadata = {
    title: {
        default: "FlightAgent — Flight Monitoring & EU261 Compensation",
        template: "%s | FlightAgent",
    },
    description: "Monitor your flights, get disruption alerts, and generate EU261 compensation claims automatically.",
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

                  gtag('consent', 'default', {
                    analytics_storage:    'denied',
                    ad_storage:           'denied',
                    ad_user_data:         'denied',
                    ad_personalization:   'denied',
                    wait_for_update:      500,
                  });

                  // Driver links carry a secret token: never report their URL.
                  if (location.pathname.indexOf('/ops/share/') === -1) {
                    gtag('config', '${GA_ID}');
                  }
                `}
            </Script>

            <body className="antialiased bg-[#fafafa] text-slate-900" suppressHydrationWarning>
                <SessionProvider>
                    <NextIntlClientProvider messages={messages}>
                        <ConsumerChrome hideOn="driver-view"><BuyNowVariantBootstrap /></ConsumerChrome>
                        <div className="flex min-h-screen flex-col">
                            <div className="flex-1">{children}</div>
                            <ConsumerChrome hideOn="transfers-module"><Footer /></ConsumerChrome>
                        </div>
                    </NextIntlClientProvider>
                </SessionProvider>

                {/* Restores prior consent + shows banner for first-time visitors */}
                <ConsumerChrome hideOn="driver-view"><AnalyticsProvider /></ConsumerChrome>
            </body>
        </html>
    );
}
