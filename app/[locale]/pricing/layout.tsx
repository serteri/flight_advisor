import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isMonitoringPublic } from '@/lib/flightData/monitoringAccess';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

// The page itself is a client component, so its metadata lives here.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: 'PricingPage.guardian' });
    const description = isMonitoringPublic() ? t('subtitle') : (await getTranslations({ locale, namespace: 'Home.monitoringClosed' }))('pricingDescription');
    return localizedMetadata(locale, '/pricing', t('title'), description);
}

export default async function PricingLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    if (isMonitoringPublic()) return children;
    const t = await getTranslations('Home.monitoringClosed');
    return (
        <>
            <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-medium text-amber-900">
                {t('title')}. {t('body')}
            </p>
            {children}
        </>
    );
}
