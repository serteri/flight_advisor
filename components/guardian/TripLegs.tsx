'use client';

// The flights of one trip: status per flight, add a connecting or return flight,
// remove one. Times and routes come from the server's verified lookup.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MAX_SEGMENTS_PER_TRIP } from '@/lib/guardian/segments';

export type TripLeg = {
    id: string;
    airlineCode: string;
    flightNumber: string;
    origin: string;
    destination: string;
    departureDate: Date | string;
    monitorState?: unknown;
};

type LegOption = { key: string; origin: { iata: string | null }; destination: { iata: string | null }; departureLocal?: string | null };
type FirstState = { status?: string | null; delayMinutes?: number | null } | null;

export function TripLegs({ tripId, legs, firstState, canEdit }: { tripId: string; legs: TripLeg[]; firstState: FirstState; canEdit: boolean }) {
    const t = useTranslations('TripLegs');
    const router = useRouter();
    const [flightNumber, setFlightNumber] = useState('');
    const [date, setDate] = useState('');
    const [options, setOptions] = useState<LegOption[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const statusOf = (leg: TripLeg, index: number) => {
        const state = (index === 0 ? firstState : leg.monitorState) as FirstState;
        const status = (state?.status ?? '').toUpperCase();
        if (status === 'CANCELLED') return t('cancelled');
        if (status === 'DELAYED') return t('delayed', { minutes: state?.delayMinutes ?? 0 });
        if (status === 'ON_TIME') return t('onTime');
        return t('notChecked');
    };

    async function call(url: string, init: RequestInit) {
        setBusy(true);
        setError(null);
        try {
            const response = await fetch(url, init);
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || t('failed'));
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
            <ul className="divide-y divide-slate-100">
                {legs.map((leg, index) => (
                    <li key={leg.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <span className="text-slate-800">
                            <strong>{leg.airlineCode}{leg.flightNumber}</strong> {leg.origin} → {leg.destination} · {new Date(leg.departureDate).toISOString().slice(0, 10)}
                        </span>
                        <span className="flex items-center gap-3">
                            <span className="text-slate-500">{statusOf(leg, index)}</span>
                            {canEdit && index > 0 && (
                                <button type="button" disabled={busy} onClick={() => remove(leg.id)} className="text-red-700 underline disabled:opacity-50">{t('remove')}</button>
                            )}
                        </span>
                    </li>
                ))}
            </ul>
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
