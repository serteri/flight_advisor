'use client';

// The flights of one trip: status per flight, add a connecting or return flight,
// remove one. Times and routes come from the server's verified lookup.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { canExport } from '@/lib/calendar/flightEvents';
import { MAX_SEGMENTS_PER_TRIP } from '@/lib/guardian/segments';
import { formatCheckTime } from '@/lib/guardian/checkTimeFormat';
import { legView, monitoringEnded, type LegCheckLike, type MonitoringState, type TripStateLike } from '@/lib/guardian/tripPresentation';
import { intlLocaleFor } from '@/lib/i18n/appLocale';

export type TripLeg = {
    id: string;
    airlineCode: string;
    flightNumber: string;
    origin: string;
    destination: string;
    departureDate: Date | string;
    monitorState?: unknown;
    scheduledArrivalUtc?: Date | string | null;
    scheduledDepartureUtc?: Date | string | null;
    scheduledDepartureLocal?: string | null;
};

type LegOption = { key: string; origin: { iata: string | null }; destination: { iata: string | null }; departureLocal?: string | null };

export const MONITORING_STYLE: Record<MonitoringState, string> = {
    SCHEDULED: 'border-sky-200 bg-sky-50 text-sky-800',
    ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    PAUSED: 'border-amber-200 bg-amber-50 text-amber-900',
    COMPLETED: 'border-slate-200 bg-slate-100 text-slate-700',
    UNAVAILABLE: 'border-red-200 bg-red-50 text-red-800',
};

export function TripLegs({ tripId, legs, trip, checks, canEdit }: { tripId: string; legs: TripLeg[]; trip: TripStateLike; checks: LegCheckLike[]; canEdit: boolean }) {
    const t = useTranslations('TripLegs');
    const tv = useTranslations('GuardianV2');
    const locale = useLocale();
    const day = (value: Date | string) => new Intl.DateTimeFormat(intlLocaleFor(locale), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(value));
    const checkTime = (value: Date) => formatCheckTime(value, intlLocaleFor(locale), legs[0]); // same clock as the rest of the page
    const router = useRouter();
    const [flightNumber, setFlightNumber] = useState('');
    const [date, setDate] = useState('');
    const [options, setOptions] = useState<LegOption[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const exportable = legs.filter((leg) => canExport(leg));
    const calendarUrl = (segmentId?: string) => `/api/trips/${tripId}/calendar?lang=${locale}${segmentId ? `&segment=${encodeURIComponent(segmentId)}` : ''}`;

    async function call(url: string, init: RequestInit) {
        setBusy(true);
        setError(null);
        try {
            const response = await fetch(url, init);
            const data = await response.json().catch(() => ({}));
            // Server messages are English; other languages get the translated one.
            if (!response.ok) throw new Error((locale === 'en' && data.error) || t('failed'));
            return data;
        } catch (e) {
            setError(e instanceof Error ? e.message : t('failed'));
            return null;
        } finally {
            setBusy(false);
        }
    }

    const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

    async function find() {
        setOptions([]);
        const data = await call('/api/flights/lookup', post({ flightNumber, date }));
        if (!data) return;
        if (data.status === 'FOUND') setOptions(data.options ?? []);
        else setError(t('notFound'));
    }

    async function add(legKey: string) {
        if (!(await call(`/api/trips/${tripId}/segments`, post({ flightNumber, date, legKey })))) return;
        setOptions([]);
        setFlightNumber('');
        setDate('');
        router.refresh();
    }

    async function remove(segmentId: string) {
        if (await call(`/api/trips/${tripId}/segments?segmentId=${encodeURIComponent(segmentId)}`, { method: 'DELETE' })) router.refresh();
    }

    return (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">{t('title')}</h3>
            <ol className="space-y-3">
                {legs.map((leg, index) => {
                    const view = legView(trip, leg, index, checks);
                    return (
                        <li key={leg.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-slate-800">
                                    <strong>{leg.airlineCode}{leg.flightNumber}</strong> {leg.origin} → {leg.destination} · {day(leg.departureDate)}
                                </span>
                                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${MONITORING_STYLE[view.monitoring]}`}>
                                    {tv(`monitoring.${view.monitoring}`)}
                                </span>
                            </div>
                            <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                                <div>
                                    <dt className="text-xs text-slate-500">{tv('flightStatus.title')}</dt>
                                    <dd className="font-semibold text-slate-900">
                                        {view.flight === 'DELAYED' ? t('delayed', { minutes: view.delayMinutes }) : tv(`flightStatus.${view.flight}`)}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-xs text-slate-500">{tv('check.last')}</dt>
                                    <dd className="text-slate-900">{view.lastSuccessful ? checkTime(view.lastSuccessful) : tv('check.none')}</dd>
                                </div>
                                {!monitoringEnded(view.monitoring) && (
                                <div>
                                    <dt className="text-xs text-slate-500">{tv('check.next')}</dt>
                                    <dd className="text-slate-900">{view.next ? checkTime(view.next.runAt) : tv('check.notScheduled')}</dd>
                                </div>
                                )}
                            </dl>
                            {canExport(leg) && (
                                <a href={calendarUrl(leg.id)} download className="mt-2 mr-4 inline-block font-semibold text-sky-700 underline">{t('calendar')}</a>
                            )}
                            {canEdit && index > 0 && (
                                <button type="button" disabled={busy} onClick={() => remove(leg.id)} className="mt-2 text-red-700 underline disabled:opacity-50">{t('remove')}</button>
                            )}
                        </li>
                    );
                })}
            </ol>
            {exportable.length > 1 && (
                <a href={calendarUrl()} download className="inline-block rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50">
                    {t('calendarAll', { count: exportable.length })}
                </a>
            )}
            <p className="text-xs text-slate-600">{exportable.length ? <><strong>{t('calendarStatic')}</strong> {t('calendarHint')}</> : t('calendarNone')}</p>
            {canEdit && legs.length < MAX_SEGMENTS_PER_TRIP && (
                <div className="space-y-2">
                    <p className="text-sm text-slate-600">{t('addHint')}</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <Input aria-label={t('flightNumber')} placeholder={t('flightNumber')} value={flightNumber} onChange={(e) => { setFlightNumber(e.target.value); setOptions([]); }} />
                        <Input aria-label={t('date')} type="date" value={date} onChange={(e) => { setDate(e.target.value); setOptions([]); }} />
                        <Button type="button" disabled={busy || !flightNumber || !date} onClick={find}>{t('find')}</Button>
                    </div>
                    {options.map((option) => (
                        <Button key={option.key} type="button" variant="outline" disabled={busy} onClick={() => add(option.key)}>
                            {t('add')}: {option.origin.iata} → {option.destination.iata} {option.departureLocal?.slice(11, 16)}
                        </Button>
                    ))}
                </div>
            )}
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
    );
}
