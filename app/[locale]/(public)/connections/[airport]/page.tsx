import { JsonLd } from '@/components/seo/JsonLd';
import { breadcrumbs } from '@/lib/seo/structuredData';
import { ToolUsage } from '@/components/analytics/ToolUsage';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { ConnectionCalculator } from '@/components/connections/ConnectionCalculator';
import { HubGrid } from '@/components/connections/HubGrid';
import { Link } from '@/i18n/routing';
import { AIRPORTS, AIRPORT_SOURCES, findAirport, type TransferType } from '@/lib/connections/airports';
import { LINKS_CHECKED } from '@/lib/sources';
import { HUB_CHECKED, HUB_FACTS, HUB_FACTS_CHECKED, HUB_HEADING, HUB_SOURCE, hubAnswer, NO_OFFICIAL_MINIMUM, TICKET_GUIDE } from '@/lib/connections/hubGuides';
import { toolDict } from '@/lib/i18n/toolText';
import { translator } from '@/lib/i18n/toolText/translate';
import { localizedMetadata } from '@/lib/seo/pageMetadata';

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
    const { locale, airport: code } = await params;
    const airport = findAirport(code);
    if (!airport) return {};
    const tx = translator(toolDict(locale));
    const vars = { iata: airport.iata, name: tx(airport.name) };
    const guide = HUB_FACTS[airport.iata] ? hubAnswer(airport.iata, tx(airport.name), locale) : null;
    return localizedMetadata(
        locale,
        `/connections/${airport.iata.toLowerCase()}`,
        guide ? `${airport.iata}: ${guide.question}` : tx('{iata} connection time: {name} layover guide', vars),
        tx('How long to allow for a connection at {name} ({iata}): estimated times by transfer type, terminal tips and a free layover risk checker.', vars),
    );
}

export default async function AirportConnectionPage({ params }: Props) {
    const { locale, airport: code } = await params;
    setRequestLocale(locale);
    const airport = findAirport(code);
    if (!airport) notFound();
    const dict = toolDict(locale);
    const tx = translator(dict);

    const facts = HUB_FACTS[airport.iata];
    const guide = facts ? hubAnswer(airport.iata, tx(airport.name), locale) : null;
    const lang = locale === 'tr' || locale === 'de' ? locale : 'en';

    const rows = ROWS.filter(([type]) => airport.hasDomestic || type === 'INT_TO_INT');

    return (
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-10">
            <JsonLd data={breadcrumbs(locale, [
                { name: 'FlightAgent', path: '/' },
                { name: tx('← All airports').replace('← ', ''), path: '/connections' },
                { name: `${tx(airport.name)} (${airport.iata})`, path: `/connections/${airport.iata.toLowerCase()}` },
            ])} />
            <header>
                <Link href="/connections" className="text-sm font-semibold text-sky-700">{tx('← All airports')}</Link>
                <h1 className="mt-2 text-4xl font-extrabold text-slate-900">{tx('Connecting at {name} ({iata})', { name: tx(airport.name), iata: airport.iata })}</h1>
                <p className="mt-2 text-slate-600">{tx(airport.city)}, {tx(airport.country)} · {tx(airport.terminals)}</p>
            </header>

            {guide && (
                <section className="rounded-2xl border border-sky-200 bg-sky-50 p-5">
                    <JsonLd data={{
                        '@context': 'https://schema.org',
                        '@type': 'FAQPage',
                        inLanguage: lang,
                        mainEntity: [{ '@type': 'Question', name: guide.question, acceptedAnswer: { '@type': 'Answer', text: guide.answer } }],
                    }} />
                    <h2 className="text-xl font-bold text-slate-900">{guide.question}</h2>
                    <p className="mt-2 text-slate-700">{guide.answer}</p>
                    <p className="mt-2 text-sm text-slate-600">{NO_OFFICIAL_MINIMUM[lang]}</p>
                </section>
            )}

            <section className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h2 className="text-xl font-bold text-slate-900">{tx('FlightAgent estimates: time to allow')}</h2>
                    <table className="mt-3 w-full text-sm">
                        <tbody>
                            {rows.map(([type, label]) => (
                                <tr key={type} className="border-b border-slate-100">
                                    <th scope="row" className="py-2 text-left font-normal">{tx(label)}</th>
                                    <td className="py-2 text-right font-semibold tabular-nums">{tx('{n} min', { n: airport.mct[type] })}</td>
                                </tr>
                            ))}
                            <tr>
                                <th scope="row" className="py-2 text-left font-normal">{tx('Extra for a terminal change')}</th>
                                <td className="py-2 text-right font-semibold tabular-nums">
                                    {airport.terminalChangeMinutes ? `+${tx('{n} min', { n: airport.terminalChangeMinutes })}` : tx('None')}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <p className="mt-3 text-xs text-slate-500">
                        {tx('FlightAgent planning estimates for one ticket with bags checked through, not official airline minimum connection times. Bag collection and separate tickets add time.')}
                    </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h2 className="text-xl font-bold text-slate-900">{tx('FlightAgent tips')}</h2>
                    <p className="mt-3 text-sm text-slate-700"><strong>{tx('Passport and customs:')}</strong> {tx(airport.borderNote)}</p>
                    <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                        {airport.tips.map((tip) => <li key={tip}>{tx(tip)}</li>)}
                    </ul>
                    {AIRPORT_SOURCES[airport.iata] ? (
                        <p className="mt-4 border-t border-slate-100 pt-3 text-sm">
                            <a href={AIRPORT_SOURCES[airport.iata].href} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-800 underline underline-offset-4">{tx(AIRPORT_SOURCES[airport.iata].label)} ↗</a>
                            <span className="block text-xs text-slate-500">{tx('Link checked {date}. Our times and tips are not the airport’s: check there before you travel.', { date: LINKS_CHECKED })}</span>
                        </p>
                    ) : (
                        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">{tx('No official source checked for this airport yet. Confirm with the airport or your airline.')}</p>
                    )}
                </div>
            </section>

            <section>
                <h2 className="text-xl font-bold text-slate-900">{TICKET_GUIDE[lang].heading}</h2>
                <div className="mt-3 grid gap-4 md:grid-cols-2">
                    {TICKET_GUIDE[lang].items.map((item) => (
                        <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-5">
                            <h3 className="font-bold text-slate-900">{item.title}</h3>
                            <p className="mt-2 text-sm text-slate-700">{item.body}</p>
                        </div>
                    ))}
                </div>
            </section>

            {facts && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                    <h2 className="text-xl font-bold text-slate-900">{HUB_HEADING[lang]}</h2>
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">
                        {facts.map((fact) => (
                            <li key={fact.text.en}>
                                {fact.text[lang]}{' '}
                                <a href={fact.href} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-800 underline underline-offset-4">{HUB_SOURCE[lang]} ↗</a>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-xs text-slate-500">{HUB_CHECKED[lang].replace('{date}', HUB_FACTS_CHECKED)}</p>
                </section>
            )}

            <section>
                <h2 className="mb-4 text-2xl font-bold text-slate-900">{tx('Check your {iata} layover', { iata: airport.iata })}</h2>
                <ToolUsage tool="connections"><ConnectionCalculator key={airport.iata} initialAirport={airport.iata} dict={dict} /></ToolUsage>
            </section>

            <section>
                <h2 className="mb-4 text-xl font-bold text-slate-900">{tx('Other hubs')}</h2>
                <HubGrid exclude={airport.iata} dict={dict} />
            </section>
        </div>
    );
}
