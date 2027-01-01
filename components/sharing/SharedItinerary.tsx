'use client';

// The itinerary behind a share link. The token is the URL fragment (/share#...),
// which browsers never send to a server; it is posted in the request body.

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { FlightDataAttribution } from '@/components/FlightDataAttribution';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { intlLocaleFor } from '@/lib/i18n/appLocale';
import type { SharedFlight } from '@/lib/sharing/view';

type Data = { expiresAt: string; flights: SharedFlight[] };

const STATUS_STYLE: Record<SharedFlight['status'], string> = {
    ON_TIME: 'bg-emerald-100 text-emerald-800',
    DELAYED: 'bg-amber-100 text-amber-900',
    CANCELLED: 'bg-red-100 text-red-800',
    UNABLE_TO_VERIFY: 'bg-slate-100 text-slate-700',
    NOT_VERIFIED: 'bg-slate-100 text-slate-700',
};

export function SharedItinerary() {
    const t = useTranslations('TripShare.page');
    const locale = useLocale();
    const [data, setData] = useState<Data | 'loading' | 'gone' | 'error'>('loading');

    useEffect(() => {
        let latest = 0;
        const load = () => {
            const request = ++latest;
            fetch('/api/share', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: window.location.hash.slice(1) }),
                cache: 'no-store',
                referrerPolicy: 'no-referrer',
            })
                .then(async (r) => (r.ok ? ((await r.json()) as Data) : r.status === 404 ? 'gone' : 'error'))
                .catch(() => 'error' as const)
                .then((next) => { if (request === latest) setData(next); });
        };
        load();
        window.addEventListener('hashchange', load);
        return () => { latest++; window.removeEventListener('hashchange', load); };
    }, []);

    if (typeof data === 'string') {
        return (
            <main className="mx-auto max-w-md px-4 py-16 text-center">
                <p role="status" className="text-slate-700">{t(data)}</p>
            </main>
        );
    }

    const intl = intlLocaleFor(locale);
    const day = (iso: string) => new Intl.DateTimeFormat(intl, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
    const clock = (iso: string) => new Intl.DateTimeFormat(intl, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(new Date(iso));
    const duration = (minutes: number) => t('hoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 });
    // Airport-local when stored; otherwise the instant, clearly marked UTC.
    const time = ({ local, utc }: SharedFlight['departure']) => {
        if (local) return { clock: local.slice(11, 16), day: day(`${local.slice(0, 10)}T00:00:00Z`), zone: t('localTime'), suffix: '' };
        if (utc) return { clock: clock(utc), day: day(utc), zone: t('utcOnly'), suffix: 'UTC' };
        return null;
    };

    const end = (label: string, place: SharedFlight['from'], value: SharedFlight['departure'], terminal: string | null, gate: string | null) => {
        const shown = time(value);
        return (
            <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="text-3xl font-black tabular-nums text-slate-900">{shown?.clock ?? '—'}{shown?.suffix && <span className="ml-1.5 text-lg font-bold">{shown.suffix}</span>}</p>
                <p className="text-sm text-slate-600">{shown ? `${shown.day} · ${shown.zone}` : t('timeUnknown')}</p>
                <p className="mt-2 font-bold text-slate-900">{place.code ? `${place.city} (${place.code})` : t('airportUnknown')}</p>
                {place.airport && <p className="text-sm text-slate-600">{place.airport}</p>}
                {(terminal || gate) && (
                    <p className="text-sm text-slate-700">{[terminal && t('terminal', { value: terminal }), gate && t('gate', { value: gate })].filter(Boolean).join(' · ')}</p>
                )}
            </div>
        );
    };

    return (
        <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 md:py-10">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p lang="en" className="text-sm font-bold text-slate-900">Flight<span className="text-sky-600">Agent</span></p>
                    <h1 className="mt-1 text-2xl font-black text-slate-900 md:text-3xl">{t('title')}</h1>
                    <p className="text-sm text-slate-600">{t('readOnly', { date: day(data.expiresAt) })}</p>
                </div>
                <LanguageSwitcher />
            </header>

            <ol className="space-y-3">
                {data.flights.map((flight, index) => (
                    <li key={index}>
                        {flight.connectionMinutes !== null && (
                            <p className="mb-3 rounded-xl border border-dashed border-slate-300 px-4 py-2 text-center text-sm font-semibold text-slate-700">
                                {t('connection', { airport: flight.from.city, time: duration(flight.connectionMinutes) })}
                            </p>
                        )}
                        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="font-bold text-slate-900">{flight.flight}{flight.airline !== flight.flight.slice(0, 2) && <span className="font-normal text-slate-600"> · {flight.airline}</span>}</h2>
                                <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[flight.status]}`}>
                                    {flight.status === 'DELAYED' && flight.delayMinutes > 0 ? t('delayedBy', { minutes: flight.delayMinutes }) : t(`status.${flight.status}`)}
                                </span>
                            </div>
                            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
                                {end(t('departure'), flight.from, flight.departure, flight.departureTerminal, flight.departureGate)}
                                {end(t('arrival'), flight.to, flight.arrival, flight.arrivalTerminal, flight.arrivalGate)}
                            </div>
                            <p className="mt-4 text-xs text-slate-500">
                                {flight.checkedAt ? t('checked', { time: `${day(flight.checkedAt)}, ${clock(flight.checkedAt)} UTC` }) : t('notChecked')}
                            </p>
                        </article>
                    </li>
                ))}
            </ol>

            <p className="rounded-xl bg-slate-100 p-4 text-sm text-slate-700">{t('disclaimer')}</p>
            <FlightDataAttribution label={t('attribution')} className="text-xs text-slate-500" />
        </main>
    );
}
