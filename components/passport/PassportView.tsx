'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { getAirlineName } from '@/lib/airline-names';
import { intlLocaleFor } from '@/lib/i18n/appLocale';
import {
    annual, inYear, routes as routesOf, summarize, yearsOf, DELAY_THRESHOLD_MIN,
    type Airport, type FlightCategory, type PassportFlight, type Ranked,
} from '@/lib/passport/stats';
import { PassportMap } from '@/components/passport/PassportMap';

const TABS: FlightCategory[] = ['arrived', 'recorded', 'upcoming', 'cancelled', 'unverified'];
const PAGE = 20;
const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';

function Stat({ label, value, note, className = '' }: { label: string; value: ReactNode; note?: ReactNode; className?: string }) {
    return (
        <div className={`rounded-2xl border border-white/10 bg-white/5 p-4 ${className}`}>
            <dt className="text-xs font-semibold uppercase tracking-wider text-sky-200">{label}</dt>
            <dd className="mt-1 text-2xl font-black text-white md:text-3xl">{value}</dd>
            {note && <dd className="mt-1 text-xs text-slate-300">{note}</dd>}
        </div>
    );
}

export function PassportView({ flights, airports }: { flights: PassportFlight[]; airports: Record<string, Airport> }) {
    const t = useTranslations('Passport');
    const locale = intlLocaleFor(useLocale());
    const [year, setYear] = useState<string | null>(null);
    const [tab, setTab] = useState<FlightCategory>(() => (flights.some((f) => f.category === 'arrived') ? 'arrived' : 'recorded'));
    const [airport, setAirport] = useState<string | null>(null);
    const [shown, setShown] = useState(PAGE);

    const lookup = (iata: string) => airports[iata] ?? null;
    const summary = summarize(flights, lookup, year);
    const filtered = useMemo(() => inYear(flights, year), [flights, year]);
    const mapRoutes = useMemo(() => routesOf(filtered), [filtered]);
    const years = yearsOf(flights);

    const number = (value: number) => new Intl.NumberFormat(locale).format(value);
    const region = new Intl.DisplayNames([locale], { type: 'region' });
    const date = (value: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
    const duration = (minutes: number) => t('hoursMinutes', { h: number(Math.floor(minutes / 60)), m: minutes % 60 });
    const km = (value: number) => t('km', { value: number(value) });
    const place = (iata: string) => airports[iata]?.city || iata;
    const route = (f: PassportFlight) => (f.origin && f.destination ? `${f.origin} → ${f.destination}` : t('routeUnknown'));

    const list = filtered.filter((f) => f.category === tab && (!airport || f.origin === airport || f.destination === airport));
    const choose = (next: () => void) => { next(); setShown(PAGE); };

    const topList = (title: string, items: Ranked[], label: (code: string) => string) => (
        <section className={CARD}>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {items.length === 0 ? <p className="mt-3 text-sm text-slate-500">{t('noData')}</p> : (
                <ol className="mt-3 space-y-2">
                    {items.map((item) => (
                        <li key={item.code} className="text-sm">
                            <div className="flex justify-between gap-3">
                                <span className="min-w-0 truncate text-slate-700">{label(item.code)}</span>
                                <span className="font-semibold tabular-nums text-slate-900">{t('flightsCount', { count: item.count })}</span>
                            </div>
                            <div className="mt-1 h-1.5 rounded bg-slate-100"><div className="h-full rounded bg-sky-500" style={{ width: `${(item.count / items[0].count) * 100}%` }} /></div>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );

    const extreme = (title: string, f: PassportFlight | null) => (
        <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
            {f ? (
                <Link href={`/dashboard/guardian/${f.tripId}`} className="mt-1 block rounded-lg hover:bg-slate-50">
                    <span className="block text-lg font-black text-slate-900">{route(f)}</span>
                    <span className="block text-sm text-slate-600">{f.flight} · {date(f.date)}</span>
                    <span className="block text-sm text-slate-600">{t('approx', { value: km(f.distanceKm!) })}</span>
                </Link>
            ) : <p className="mt-1 text-sm text-slate-500">{t('noData')}</p>}
        </div>
    );

    const delayText = (f: PassportFlight) => {
        if (f.category === 'cancelled') return t('categories.cancelled');
        if (f.category === 'unverified') return t(`reasons.${f.reason}`);
        if (f.category === 'upcoming') return t('categories.upcoming');
        if (f.category === 'recorded') return t('fromSchedule');
        if (f.arrivalDelayMin === null) return t('landedNoTime');
        return f.arrivalDelayMin >= DELAY_THRESHOLD_MIN ? t('late', { m: f.arrivalDelayMin }) : t('onTime');
    };
    const durationText = (f: PassportFlight) => (f.durationMin === null ? '—' : `${duration(f.durationMin)} · ${t(`source.${f.durationSource}`)}`);
    const distanceText = (f: PassportFlight) => (f.distanceKm === null ? '—' : t('approx', { value: km(f.distanceKm) }));

    return (
        <div className="space-y-6">
            <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 p-4 md:p-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p lang="en" className="text-xs font-bold uppercase tracking-[0.3em] text-sky-300">FlightAgent</p>
                        <h1 className="mt-1 text-2xl font-black text-white md:text-4xl">{t('title')}</h1>
                        <p className="mt-1 max-w-xl text-sm text-slate-300">{t('subtitle')}</p>
                    </div>
                    <label className="text-sm font-semibold text-sky-100">
                        {t('year')}{' '}
                        <select value={year ?? ''} onChange={(e) => choose(() => { setYear(e.target.value || null); setAirport(null); })}
                            className="ml-1 rounded-lg border border-white/20 bg-slate-800 px-3 py-2 text-white">
                            <option value="">{t('allYears')}</option>
                            {years.map((y) => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </label>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                    <Stat label={t('stats.flights')} value={number(summary.past)}
                        note={t('stats.flightsNote', { verified: summary.verified, scheduled: summary.past - summary.verified, journeys: summary.journeys })} />
                    <Stat label={t('stats.distance')} value={km(summary.distanceKm)}
                        note={[t('stats.distanceNote', { verified: km(summary.verifiedDistanceKm) }), summary.distanceMissing ? t('stats.missing', { count: summary.distanceMissing }) : ''].filter(Boolean).join(' · ')} />
                    <Stat label={t('stats.duration')} value={duration(summary.reportedMinutes + summary.scheduleMinutes)}
                        note={t('stats.durationNote', { reported: duration(summary.reportedMinutes), schedule: duration(summary.scheduleMinutes) })} />
                    <Stat label={t('stats.countries')} value={number(summary.countries.length)}
                        note={[t('stats.itinerary'), summary.transitOnlyCountries.length ? t('stats.transitOnly', { count: summary.transitOnlyCountries.length }) : ''].filter(Boolean).join(' · ')} />
                    <Stat label={t('stats.airports')} value={number(summary.airports)} note={t('stats.itinerary')} className="col-span-2 sm:col-span-1" />
                </dl>
            </section>

            <section aria-label={t('map.title')}>
                <PassportMap routes={mapRoutes} airports={airports} selected={airport} onSelect={(a) => choose(() => { setAirport(a); setTab(filtered.some((f) => f.category === 'arrived' && (f.origin === a || f.destination === a)) ? 'arrived' : 'recorded'); })} />
                <p className="mt-2 text-xs text-slate-500">{t('map.note')}</p>
            </section>

            {summary.countries.length > 0 && (
                <section className={CARD}>
                    <h2 className="text-lg font-bold text-slate-900">{t('countriesTitle')}</h2>
                    <ul className="mt-3 flex flex-wrap gap-2">
                        {summary.countries.map((code) => {
                            const transit = summary.transitOnlyCountries.includes(code);
                            return (
                                <li key={code} className={`flex items-center gap-2 rounded-full border-2 py-1 pl-1 pr-3 text-sm ${transit ? 'border-dashed border-slate-300 text-slate-600' : 'border-sky-700 text-slate-800'}`}>
                                    <span className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-black ${transit ? 'bg-slate-100' : 'bg-sky-700 text-white'}`}>{code}</span>
                                    {region.of(code)}
                                    {transit && <span className="text-xs text-slate-500">({t('transit')})</span>}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
                {topList(t('topAirlines'), summary.topAirlines, (code) => (getAirlineName(code) === code ? code : `${getAirlineName(code)} (${code})`))}
                {topList(t('topAirports'), summary.topAirports, (code) => `${code} · ${place(code)}`)}

                <section className={CARD}>
                    <h2 className="text-lg font-bold text-slate-900">{t('delays.title')}</h2>
                    <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                        {([
                            ['delayed', t('delays.of', { n: summary.delays.delayed, total: summary.delays.reported })],
                            ['long', number(summary.delays.long)],
                            ['total', duration(summary.delays.totalMinutes)],
                            ['cancelled', number(summary.cancelled)],
                        ] as const).map(([key, value]) => (
                            <div key={key} className="rounded-xl bg-slate-50 p-3">
                                <dt className="text-xs text-slate-500">{t(`delays.${key}`)}</dt>
                                <dd className="mt-1 text-xl font-black text-slate-900">{value}</dd>
                            </div>
                        ))}
                    </dl>
                    <p className="mt-3 text-xs text-slate-500">{t('delays.note', { count: summary.delays.noReport })}</p>
                </section>

                <section className={CARD}>
                    <h2 className="text-lg font-bold text-slate-900">{t('records')}</h2>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        {extreme(t('longest'), summary.longest)}
                        {extreme(t('shortest'), summary.shortest)}
                    </div>
                </section>
            </div>

            {annual(flights, lookup).length > 0 && (
                <section className={CARD}>
                    <h2 className="text-lg font-bold text-slate-900">{t('annual.title')}</h2>
                    <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-xs sm:text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 text-left text-[10px] uppercase text-slate-500 sm:text-xs sm:tracking-wider">
                                    {(['year', 'flights', 'verified', 'distance', 'time', 'cancelled'] as const).map((k) => <th key={k} scope="col" className="py-2 pr-1 sm:pr-3">{t(`annual.${k}`)}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {annual(flights, lookup).map((row) => (
                                    <tr key={row.year} className="border-b border-slate-100 tabular-nums">
                                        <th scope="row" className="py-2 pr-3 text-left">
                                            <button type="button" className="font-bold text-sky-700 underline underline-offset-4" aria-pressed={year === row.year}
                                                onClick={() => choose(() => { setYear(year === row.year ? null : row.year); setAirport(null); })}>{row.year}</button>
                                        </th>
                                        <td className="py-2 pr-3">{number(row.flights)}</td>
                                        <td className="py-2 pr-3">{number(row.verified)}</td>
                                        <td className="py-2 pr-3">{km(row.distanceKm)}</td>
                                        <td className="py-2 pr-3">{duration(row.minutes)}</td>
                                        <td className="py-2 pr-3">{number(row.cancelled)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <section className={CARD}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{t('list.title')}</h2>
                    {airport && (
                        <button type="button" className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900" onClick={() => choose(() => setAirport(null))}>
                            {t('list.filtered', { airport })} ✕
                        </button>
                    )}
                </div>
                <div className="mt-3 flex gap-2 overflow-x-auto" role="group" aria-label={t('list.title')}>
                    {TABS.map((key) => (
                        <button key={key} type="button" aria-pressed={tab === key} onClick={() => choose(() => setTab(key))}
                            className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold ${tab === key ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600'}`}>
                            {t(`categories.${key}`)} ({filtered.filter((f) => f.category === key).length})
                        </button>
                    ))}
                </div>
                <p className="mt-2 text-xs text-slate-500">{t(`list.help.${tab}`)}</p>

                {list.length === 0 ? <p className="mt-4 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">{t('list.empty')}</p> : (
                    <>
                        <ul className="mt-3 divide-y divide-slate-100 lg:hidden">
                            {list.slice(0, shown).map((f) => (
                                <li key={f.key}>
                                    <Link href={`/dashboard/guardian/${f.tripId}`} className="block py-3">
                                        <span className="flex justify-between gap-3"><span className="font-bold text-slate-900">{route(f)}</span><span className="text-sm text-slate-600">{date(f.date)}</span></span>
                                        <span className="mt-1 block text-sm text-slate-600">{f.flight} · {distanceText(f)}</span>
                                        <span className="block text-sm text-slate-600">{durationText(f)}</span>
                                        <span className="block text-sm font-medium text-slate-800">{delayText(f)}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        <div className="mt-3 hidden overflow-x-auto lg:block">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
                                        {(['date', 'flight', 'route', 'duration', 'distance', 'status'] as const).map((k) => <th key={k} scope="col" className="py-2 pr-3">{t(`list.${k}`)}</th>)}
                                        <th scope="col"><span className="sr-only">{t('list.view')}</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {list.slice(0, shown).map((f) => (
                                        <tr key={f.key} className="border-b border-slate-100">
                                            <td className="py-2 pr-3 whitespace-nowrap">{date(f.date)}</td>
                                            <td className="py-2 pr-3 font-semibold">{f.flight}</td>
                                            <td className="py-2 pr-3 whitespace-nowrap">{route(f)}</td>
                                            <td className="py-2 pr-3">{durationText(f)}</td>
                                            <td className="py-2 pr-3 whitespace-nowrap">{distanceText(f)}</td>
                                            <td className="py-2 pr-3">{delayText(f)}</td>
                                            <td className="py-2"><Link href={`/dashboard/guardian/${f.tripId}`} className="font-semibold text-sky-700">{t('list.view')}</Link></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {list.length > shown && (
                            <button type="button" className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold" onClick={() => setShown(shown + PAGE)}>{t('list.more')}</button>
                        )}
                    </>
                )}
            </section>

            <section className="rounded-2xl bg-slate-100 p-4 text-xs text-slate-600">
                <h2 className="font-bold text-slate-800">{t('about.title')}</h2>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                    {(['flown', 'estimates', 'scope'] as const).map((k) => <li key={k}>{t(`about.${k}`)}</li>)}
                </ul>
            </section>
        </div>
    );
}
