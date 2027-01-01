import { JsonLd } from '@/components/seo/JsonLd';
import { breadcrumbs } from '@/lib/seo/structuredData';
import { ToolUsage } from '@/components/analytics/ToolUsage';
import { RelatedTools } from '@/components/RelatedTools';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { SeatMapView } from '@/components/seats/SeatMapView';
import { Link } from '@/i18n/routing';
import { CABIN_LABEL, SEAT_MAP_NOTE } from '@/lib/seats/labels';
import { findSeatMap, SEAT_MAPS } from '@/lib/seats/layouts';
import { toolDict } from '@/lib/i18n/toolText';
import { translator } from '@/lib/i18n/toolText/translate';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

type Props = { params: Promise<{ locale: string; slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
    return SEAT_MAPS.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale, slug } = await params;
    const map = findSeatMap(slug);
    if (!map) return {};
    const tx = translator(toolDict(locale));
    const vars = { airline: map.airline, aircraft: map.aircraft, n: map.totalSeats, variant: tx(map.variantLabel) };
    return localizedMetadata(
        locale,
        `/seats/${map.slug}`,
        tx('{airline} {aircraft} seat map ({n} seats)', vars),
        tx('Row-by-row seat map of the {airline} {aircraft}, {variant}: every seat, exits, lavatories and which seats to pick or avoid.', vars),
    );
}

export default async function SeatMapPage({ params }: Props) {
    const { locale, slug } = await params;
    setRequestLocale(locale);
    const map = findSeatMap(slug);
    if (!map) notFound();
    const dict = toolDict(locale);
    const tx = translator(dict);

    return (
        <div className="mx-auto max-w-5xl space-y-8 px-4 py-10">
            <JsonLd data={breadcrumbs(locale, [
                { name: 'FlightAgent', path: '/' },
                { name: tx('← All seat maps').replace('← ', ''), path: '/seats' },
                { name: tx('{airline} {aircraft} seat map', { airline: map.airline, aircraft: map.aircraft }), path: `/seats/${map.slug}` },
            ])} />
            <header>
                <Link href="/seats" className="text-sm font-semibold text-sky-700">{tx('← All seat maps')}</Link>
                <h1 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">{tx('{airline} {aircraft} seat map', { airline: map.airline, aircraft: map.aircraft })}</h1>
                <p className="mt-2 text-slate-600">{tx(map.variantLabel)} · {tx('{n} seats', { n: map.totalSeats })}</p>
            </header>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
                <table className="w-full text-left text-sm">
                    <thead className="text-slate-500">
                        <tr><th className="py-1">{tx('Cabin')}</th><th>{tx('Seats')}</th><th>{tx('Layout')}</th><th>{tx('Pitch (approx.)')}</th><th>{tx(map.widthSource ? 'Width' : 'Width (approx.)')}</th></tr>
                    </thead>
                    <tbody>
                        {map.cabins.map((c) => (
                            <tr key={c.code} className="border-t border-slate-100">
                                <th scope="row" className="py-2 font-semibold">{tx(CABIN_LABEL[c.code])}</th>
                                <td>{c.seats}</td><td>{c.layout}</td><td>{tx(c.pitch)}</td><td>{tx(c.width)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {map.widthSource ? (
                <p className="text-xs text-slate-500">
                    <a className="underline" href={map.widthSource.url} rel="noopener noreferrer" target="_blank">{tx('Seat widths from the official {airline} page', { airline: map.airline })}</a>. {tx('Checked {date}. Layout and pitch are not yet checked against the airline.', { date: map.widthSource.verified })}
                </p>
            ) : (
                <p className="text-xs font-semibold text-amber-800">{tx('This map has not yet been checked against {airline}.', { airline: map.airline })}</p>
            )}
            <ToolUsage tool="seats"><SeatMapView key={map.slug} slug={map.slug} dict={dict} /></ToolUsage>
            <p className="text-xs text-slate-500">
                {tx(SEAT_MAP_NOTE)} {tx('FlightAgent is not affiliated with {airline}.', { airline: map.airline })}
            </p>
            <div className="mx-auto mt-8 max-w-5xl px-4"><RelatedTools tools={['track', 'connections', 'rescue']} /></div>
        </div>
    );
}
