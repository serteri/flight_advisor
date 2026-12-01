import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { AircraftGuide } from '@/components/seats/AircraftGuide';
import { Link } from '@/i18n/routing';
import { AIRCRAFT, findAircraft } from '@/lib/seats/aircraft';
import { BODY_LABEL, CABIN_LABEL, RANGE_LABEL } from '@/lib/seats/labels';
import { seatsMetadata } from '@/lib/seats/seo';

type Props = { params: Promise<{ locale: string; slug: string }> };

// Only the curated aircraft have a guide.
export const dynamicParams = false;

export function generateStaticParams() {
    return AIRCRAFT.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const aircraft = findAircraft((await params).slug);
    if (!aircraft) return {};
    return seatsMetadata(
        `/seats/${aircraft.slug}`,
        `${aircraft.name} best seats: cabin layout and seat guide`,
        `Where to sit on the ${aircraft.name}: typical layout, seat pitch and width, a cabin zone schematic and the best and worst seat zones.`,
    );
}

const range = ([low, high]: [number, number]) => `${low}–${high}″`;

export default async function AircraftSeatPage({ params }: Props) {
    const { locale, slug } = await params;
    setRequestLocale(locale);
    const aircraft = findAircraft(slug);
    if (!aircraft) notFound();

    return (
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
            <header>
                <Link href="/seats" className="text-sm font-semibold text-sky-700">← All aircraft</Link>
                <h1 className="mt-2 text-4xl font-extrabold text-slate-900">{aircraft.name}: best seats</h1>
                <p className="mt-2 text-slate-600">{aircraft.manufacturer} · {BODY_LABEL[aircraft.bodyType]} · {RANGE_LABEL[aircraft.typicalRange]}</p>
                <p className="mt-3 max-w-3xl text-slate-700">{aircraft.summary}</p>
                <p role="note" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{aircraft.configurationNote}</p>
            </header>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-xl font-bold text-slate-900">Typical cabin specs</h2>
                <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[40rem] text-left text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                                {['Cabin', 'Layout', 'Pitch', 'Width', 'Comfort'].map((h) => <th key={h} scope="col" className="py-2 pr-4 font-semibold">{h}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {aircraft.cabins.map((c) => (
                                <tr key={c.class} className="border-b border-slate-100 align-top">
                                    <th scope="row" className="py-2 pr-4 font-semibold text-slate-900">{CABIN_LABEL[c.class]}</th>
                                    <td className="py-2 pr-4 tabular-nums">
                                        {c.layout}
                                        {c.otherLayouts && <span className="block text-xs text-slate-500">also {c.otherLayouts.join(', ')}</span>}
                                    </td>
                                    <td className="whitespace-nowrap py-2 pr-4 tabular-nums">{range(c.pitchInches)}</td>
                                    <td className="whitespace-nowrap py-2 pr-4 tabular-nums">{range(c.widthInches)}</td>
                                    <td className="py-2 text-slate-700">{c.comfortNote}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="mt-3 text-xs text-slate-500">Approximate FlightAgent estimates in inches, not airline or manufacturer figures for your flight.</p>
            </section>

            <AircraftGuide key={aircraft.slug} aircraft={aircraft} />
        </div>
    );
}
