'use client';

// Countdown to the next departure, the reminders planned for this trip, and the
// account's reminder settings.

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { intlLocaleFor } from '@/lib/i18n/appLocale';
import { ReminderSettings } from '@/components/reminders/ReminderSettings';

type Data = {
    departures: { flight: string; origin: string; utc: string; local: string | null }[];
    reminders: { flight: string; kind: string; runAt: string; status: string }[];
};

export function TripReminders({ tripId, flights }: { tripId: string; flights: number }) {
    const t = useTranslations('Reminders.trip');
    const locale = useLocale();
    const [data, setData] = useState<Data | null>(null);
    const [failed, setFailed] = useState(false);
    const [version, setVersion] = useState(0);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        let current = true;
        fetch(`/api/trips/${tripId}/reminders`)
            .then(async (r) => (r.ok ? ((await r.json()) as Data) : Promise.reject()))
            .then((next) => { if (current) { setData(next); setFailed(false); } })
            .catch(() => { if (current) setFailed(true); });
        return () => { current = false; };
    }, [tripId, flights, version]);

    const format = (value: string, zone?: string) =>
        new Intl.DateTimeFormat(intlLocaleFor(locale), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(new Date(value));
    const next = data?.departures.find((d) => new Date(d.utc).getTime() > now);
    const minutes = next ? Math.floor((new Date(next.utc).getTime() - now) / 60_000) : 0;

    return (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
            {next && (
                <div>
                    <p className="text-sm font-semibold text-slate-600">{t('countdown', { flight: next.flight })}</p>
                    <p className="text-3xl font-black tabular-nums text-slate-900">
                        {t('remaining', { days: Math.floor(minutes / 1440), hours: Math.floor((minutes % 1440) / 60), minutes: minutes % 60 })}
                    </p>
                    <p className="text-sm text-slate-600">
                        {next.local
                            ? `${format(`${next.local}:00Z`, 'UTC')} · ${t('localAt', { airport: next.origin })}`
                            : `${format(next.utc, 'UTC')} UTC · ${t('utcOnly')}`}
                    </p>
                </div>
            )}
            <div>
                <h3 className="font-semibold text-slate-900">{t('title')}</h3>
                {data && data.reminders.length === 0 && <p className="text-sm text-slate-500">{t('none')}</p>}
                {data && data.reminders.length > 0 && (
                    <ul className="mt-1 divide-y divide-slate-100 text-sm">
                        {data.reminders.map((reminder) => (
                            <li key={`${reminder.flight}-${reminder.kind}`} className="flex flex-wrap justify-between gap-2 py-2">
                                <span className="font-medium text-slate-800">{reminder.flight} · {t(`kind.${reminder.kind}`)}</span>
                                <span className="text-slate-600">{reminder.status === 'SENT' ? t('sent') : t('yourTime', { time: format(reminder.runAt) })}</span>
                            </li>
                        ))}
                    </ul>
                )}
                {failed && <p role="alert" className="text-sm text-red-700">{t('failed')}</p>}
            </div>
            <ReminderSettings onSaved={() => setVersion((v) => v + 1)} />
        </div>
    );
}
