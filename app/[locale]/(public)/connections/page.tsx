import { ToolUsage } from '@/components/analytics/ToolUsage';
import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { ConnectionCalculator } from '@/components/connections/ConnectionCalculator';
import { HubGrid } from '@/components/connections/HubGrid';
import { toolDict } from '@/lib/i18n/toolText';
import { translator } from '@/lib/i18n/toolText/translate';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const tx = translator(toolDict(locale));
    return localizedMetadata(locale, '/connections', tx('Connection Risk Checker: is your layover long enough?'), tx('Check a layover for free: time needed, step-by-step breakdown and risk level for protected and self-transfer connections at major hubs.'));
}

export default async function ConnectionsPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const dict = toolDict(locale);
    const tx = translator(dict);
    return (
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
            <header>
                <h1 className="text-4xl font-extrabold text-slate-900">{tx('Is your layover long enough?')}</h1>
                <p className="mt-3 max-w-2xl text-lg text-slate-600">
                    {tx('See how much time your connection is likely to need, where it goes, and what to check before you fly. Free, no sign-in.')}
                </p>
            </header>
            <ToolUsage tool="connections"><ConnectionCalculator dict={dict} /></ToolUsage>
            <section>
                <h2 className="mb-4 text-2xl font-bold text-slate-900">{tx('Hub airport guides')}</h2>
                <HubGrid dict={dict} />
            </section>
        </div>
    );
}
