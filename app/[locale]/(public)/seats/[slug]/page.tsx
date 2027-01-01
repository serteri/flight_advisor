import { RelatedTools } from '@/components/RelatedTools';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { SeatMapView } from '@/components/seats/SeatMapView';
import { Link } from '@/i18n/routing';
import { CABIN_LABEL, SEAT_MAP_NOTE } from '@/lib/seats/labels';
import { findSeatMap, SEAT_MAPS } from '@/lib/seats/layouts';
import { seatsMetadata } from '@/lib/seats/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
    return SEAT_MAPS.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const map = findSeatMap((await params).slug);
    if (!map) return {};
    return seatsMetadata(
        `/seats/${map.slug}`,
        `${map.airline} ${map.aircraft} seat map (${map.totalSeats} seats)`,
        `Row-by-row seat map of the ${map.airline} ${map.aircraft}, ${map.variantLabel}: every seat, exits, lavatories and which seats to pick or avoid.`,
    );
}

export default async function SeatMapPage({ params }: Props) {
    const { locale, slug } = await params;
    setRequestLocale(locale);
    const map = findSeatMap(slug);
    if (!map) notFound();

    return (
        <div className="mx-auto max-w-5xl space-y-8 px-4 py-10">
            <header>
                <Link href="/seats" className="text-sm font-semibold text-sky-700">← All seat maps</Link>
                <h1 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">{map.airline} {map.aircraft} seat map</h1>
                <p className="mt-2 text-slate-600">{map.variantLabel} · {map.totalSeats} seats</p>
            </header>
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
                <table className="w-full text-left text-sm">
                    <thead className="text-slate-500">
                        <tr><th className="py-1">Cabin</th><th>Seats</th><th>Layout</th><th>Pitch (approx.)</th><th>{map.widthSource ? 'Width' : 'Width (approx.)'}</th></tr>
                    </thead>
                    <tbody>
                        {map.cabins.map((c) => (
                            <tr key={c.code} className="border-t border-slate-100">
                                <th scope="row" className="py-2 font-semibold">{CABIN_LABEL[c.code]}</th>
                                <td>{c.seats}</td><td>{c.layout}</td><td>{c.pitch}</td><td>{c.width}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {map.widthSource ? (
                <p className="text-xs text-slate-500">
                    Seat widths from <a className="underline" href={map.widthSource.url} rel="noopener noreferrer" target="_blank">{map.airline}&apos;s official page</a>, checked {map.widthSource.verified}. Layout and pitch are not yet checked against the airline.
                </p>
            ) : (
                <p className="text-xs font-semibold text-amber-800">This map has not yet been checked against {map.airline}.</p>
            )}
            <SeatMapView key={map.slug} slug={map.slug} />
            <p className="text-xs text-slate-500">
                {SEAT_MAP_NOTE} FlightAgent is not affiliated with {map.airline}.
            </p>
            <div className="mx-auto mt-8 max-w-5xl px-4"><RelatedTools tools={['track', 'connections', 'rescue']} /></div>
        </div>
    );
}
