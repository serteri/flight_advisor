import type { Metadata } from 'next';
import { RelatedTools } from '@/components/RelatedTools';
import { setRequestLocale } from 'next-intl/server';
import { SeatDirectory } from '@/components/seats/SeatDirectory';
import { SEAT_MAP_NOTE } from '@/lib/seats/labels';
import { toolDict } from '@/lib/i18n/toolText';
import { translator } from '@/lib/i18n/toolText/translate';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const tx = translator(toolDict(locale));
    return localizedMetadata(locale, '/seats', tx('Airline seat maps: every row and seat'), tx('Row-by-row seat maps for Turkish Airlines, Emirates, Qantas, Singapore Airlines and Lufthansa long-haul aircraft, with seats to pick and avoid.'));
}

export default async function SeatsPage({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    setRequestLocale(locale);
    const dict = toolDict(locale);
    const tx = translator(dict);
    return (
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
            <header>
                <h1 className="text-4xl font-extrabold text-slate-900">{tx('Which seat should you pick?')}</h1>
                <p className="mt-3 max-w-2xl text-lg text-slate-600">
                    {tx('Row-by-row maps of specific airline cabins, with every seat. Free, no sign-in.')}
                </p>
            </header>
            <SeatDirectory dict={dict} />
            <p className="text-xs text-slate-500">{tx(SEAT_MAP_NOTE)}</p>
            <div className="mx-auto mt-8 max-w-5xl px-4"><RelatedTools tools={['track', 'connections', 'rescue']} /></div>
        </div>
    );
}
