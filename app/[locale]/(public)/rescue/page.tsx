import { JsonLd } from '@/components/seo/JsonLd';
import { freeTool } from '@/lib/seo/structuredData';
import { ToolUsage } from '@/components/analytics/ToolUsage';
import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { toolDict } from '@/lib/i18n/toolText';
import { translator } from '@/lib/i18n/toolText/translate';
import { localizedMetadata } from '@/lib/seo/pageMetadata';
import { RescueAssistant } from '@/components/rescue/RescueAssistant';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const tx = translator(toolDict(locale));
    return localizedMetadata(locale, '/rescue', tx('Flight delayed or cancelled? Rescue assistant'), tx('Free, instant steps for a delay, cancellation, missed connection or denied boarding: what to ask for, what to avoid, what to say and which evidence to keep.'));
}

export default async function RescuePage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const dict = toolDict(locale);
    const tx = translator(dict);
    return (
        <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
            <JsonLd data={freeTool(locale, '/rescue', tx('Flight delayed or cancelled? Rescue assistant'), tx('Take a breath. Pick what happened and follow the steps. Free, no sign-in.'))} />
            <header>
                <h1 className="text-3xl font-extrabold text-slate-900">{tx('Delayed or cancelled? Start here.')}</h1>
                <p className="mt-2 text-lg text-slate-700">{tx('Take a breath. Pick what happened and follow the steps. Free, no sign-in.')}</p>
            </header>
            <ToolUsage tool="rescue"><RescueAssistant dict={dict} /></ToolUsage>
        </div>
    );
}
