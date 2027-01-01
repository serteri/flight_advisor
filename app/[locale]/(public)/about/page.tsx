import { isMonitoringPublic } from '@/lib/flightData/monitoringAccess';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: 'AboutPage' });
    return localizedMetadata(locale, '/about', t('title'), isMonitoringPublic() ? t('subtitle') : (await getTranslations({ locale, namespace: 'Closed' }))('aboutSubtitle'));
}

export default function AboutPage() {
    const t = useTranslations('AboutPage');
    const closed = useTranslations('Closed');

    return (
        <div className="min-h-screen pt-32 pb-20 bg-slate-50">
            <div className="container mx-auto px-4 md:px-6 max-w-3xl">
                <h1 className="text-4xl font-bold text-slate-900 mb-6">{t('title')}</h1>
                <p className="text-2xl text-slate-500 mb-12">{isMonitoringPublic() ? t('subtitle') : closed('aboutSubtitle')}</p>

                <div className="space-y-12">
                    <section className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
                        <h2 className="text-2xl font-bold text-slate-900 mb-4">{t('mission.title')}</h2>
                        <p className="text-lg text-slate-700 leading-relaxed">
                            {isMonitoringPublic() ? t('mission.content') : closed('aboutMission')}
                        </p>
                    </section>

                    <section className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm">
                        <h2 className="text-2xl font-bold text-slate-900 mb-4">{t('story.title')}</h2>
                        <p className="text-lg text-slate-700 leading-relaxed">
                            {t('story.content')}
                        </p>
                    </section>
                </div>
            </div>
        </div>
    );
}
