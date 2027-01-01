'use client';

// The account's reminder settings. Saved as soon as a choice is made.

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { REMINDER_CHOICES, type ReminderPrefs } from '@/lib/reminders/plan';

export function ReminderSettings({ onSaved }: { onSaved?: () => void }) {
    const t = useTranslations('Reminders.settings');
    const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
    const [busy, setBusy] = useState(false);
    const [state, setState] = useState<'idle' | 'saved' | 'error'>('idle');

    const [closed, setClosed] = useState(false);

    useEffect(() => {
        fetch('/api/user/reminders')
            .then(async (r) => {
                if (r.status === 403) { setClosed(true); return null; }
                return r.ok ? ((await r.json()) as ReminderPrefs) : Promise.reject();
            })
            .then(setPrefs)
            .catch(() => setState('error'));
    }, []);

    async function change(key: keyof ReminderPrefs, value: number) {
        if (!prefs) return;
        const next = { ...prefs, [key]: value };
        setPrefs(next);
        setBusy(true);
        try {
            const response = await fetch('/api/user/reminders', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
            if (!response.ok) throw new Error();
            setState('saved');
            onSaved?.();
        } catch {
            setPrefs(prefs);
            setState('error');
        } finally {
            setBusy(false);
        }
    }

    // Not offered to this account yet.
    if (closed) return <p className="text-sm text-slate-500">{t('unavailable')}</p>;

    return (
        <div className="space-y-3">
            <p className="text-sm text-slate-600">{t('intro')}</p>
            {(Object.keys(REMINDER_CHOICES) as (keyof ReminderPrefs)[]).map((key) => (
                <label key={key} className="flex flex-col gap-1 text-sm font-medium text-slate-800 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <span>{t(key)}</span>
                    <select value={prefs?.[key] ?? 0} disabled={!prefs || busy} onChange={(e) => change(key, Number(e.target.value))}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                        {REMINDER_CHOICES[key].map((choice) => (
                            <option key={choice} value={choice}>
                                {choice === 0 ? t('off') : t(key === 'tripDaysBefore' ? 'daysBefore' : 'hoursBefore', { count: choice })}
                            </option>
                        ))}
                    </select>
                </label>
            ))}
            <p role="status" className={`text-sm ${state === 'error' ? 'text-red-700' : 'text-emerald-700'}`}>
                {state === 'saved' ? t('saved') : state === 'error' ? t('failed') : ''}
            </p>
        </div>
    );
}
