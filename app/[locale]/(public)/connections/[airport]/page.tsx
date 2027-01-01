import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { ConnectionCalculator } from '@/components/connections/ConnectionCalculator';
import { HubGrid } from '@/components/connections/HubGrid';
import { Link } from '@/i18n/routing';
import { AIRPORTS, AIRPORT_SOURCES, findAirport, type TransferType } from '@/lib/connections/airports';
import { LINKS_CHECKED } from '@/lib/sources';
import { connectionsMetadata } from '@/lib/connections/seo';

type Props = { params: Promise<{ locale: string; airport: string }> };

// Only the curated hubs have a guide; the calculator covers every other code.
export const dynamicParams = false;

export function generateStaticParams() {
    return AIRPORTS.map((a) => ({ airport: a.iata.toLowerCase() }));
}

const ROWS: Array<[TransferType, string]> = [
    ['DOM_TO_DOM', 'Domestic → Domestic'],
    ['DOM_TO_INT', 'Domestic → International'],
    ['INT_TO_DOM', 'International → Domestic'],
    ['INT_TO_INT', 'International → International'],
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const airport = findAirport((await params).airport);
    if (!airport) return {};
    return connectionsMetadata(
        `/connections/${airport.iata.toLowerCase()}`,
        `${airport.iata} connection time: ${airport.name} layover guide`,
        `How long to allow for a connection at ${airport.name} (${airport.iata}): estimated times by transfer type, terminal tips and a free layover risk checker.`,
    );
}

export default async function AirportConnectionPage({ params }: Props) {
    const { locale, airport: code } = await params;
    setRequestLocale(locale);
    const airport = findAirport(code);
    if (!airport) notFound();

    const rows = ROWS.filter(([type]) => airport.hasDomestic || type === 'INT_TO_INT');

    return (
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
            <header>
                <Link href="/connections" className="text-sm font-semibold text-sky-700">← All airports</Link>
                <h1 className="mt-2 text-4xl font-extrabold text-slate-900">Connecting at {airport.name} ({airport.iata})</h1>
                <p className="mt-2 text-slate-600">{airport.city}, {airport.country} · {airport.terminals}</p>
            </header>

            <section className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h2 className="text-xl font-bold text-slate-900">Estimated minimum connection times</h2>
                    <table className="mt-3 w-full text-sm">
                        <tbody>
                            {rows.map(([type, label]) => (
                                <tr key={type} className="border-b border-slate-100">
                                    <th scope="row" className="py-2 text-left font-normal">{label}</th>
                                    <td className="py-2 text-right font-semibold tabular-nums">{airport.mct[type]} min</td>
                                </tr>
                            ))}
                            <tr>
                                <th scope="row" className="py-2 text-left font-normal">Extra for a terminal change</th>
                                <td className="py-2 text-right font-semibold tabular-nums">
                                    {airport.terminalChangeMinutes ? `+${airport.terminalChangeMinutes} min` : 'None'}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <p className="mt-3 text-xs text-slate-500">
                        FlightAgent planning estimates for one ticket with bags checked through, not official airline minimum connection times. Bag collection and separate tickets add time.
                    </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h2 className="text-xl font-bold text-slate-900">Transfer tips</h2>
                    <p className="mt-3 text-sm text-slate-700"><strong>Passport and customs:</strong> {airport.borderNote}</p>
                    <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                        {airport.tips.map((tip) => <li key={tip}>{tip}</li>)}
                    </ul>
                    {AIRPORT_SOURCES[airport.iata] ? (
                        <p className="mt-4 border-t border-slate-100 pt-3 text-sm">
                            <a href={AIRPORT_SOURCES[airport.iata].href} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-800 underline underline-offset-4">{AIRPORT_SOURCES[airport.iata].label} ↗</a>
                            <span className="block text-xs text-slate-500">Link checked {LINKS_CHECKED}. Our times and tips are not the airport’s: check there before you travel.</span>
                        </p>
                    ) : (
                        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">No official source checked for this airport yet. Confirm with the airport or your airline.</p>
                    )}
                </div>
            </section>

            <section>
                <h2 className="mb-4 text-2xl font-bold text-slate-900">Check your {airport.iata} layover</h2>
                <ConnectionCalculator key={airport.iata} initialAirport={airport.iata} />
            </section>

            <section>
                <h2 className="mb-4 text-xl font-bold text-slate-900">Other hubs</h2>
                <HubGrid exclude={airport.iata} />
            </section>
        </div>
    );
}
