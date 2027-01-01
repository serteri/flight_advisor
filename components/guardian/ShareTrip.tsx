'use client';

// Owner controls for read-only itinerary links.

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { intlLocaleFor } from '@/lib/i18n/appLocale';

const CHOICES = ['trip', '24h', '7d', '30d'] as const;
type Share = { id: string; createdAt: string; expiresAt: string };

export function ShareTrip({ tripId }: { tripId: string }) {
    const t = useTranslations('TripShare.owner');
    const locale = useLocale();
    const [shares, setShares] = useState<Share[] | null>(null);
    const [expiry, setExpiry] = useState<string>('trip');
    const [link, setLink] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const [version, setVersion] = useState(0);
    const [closed, setClosed] = useState(false);
    const url = `/api/trips/${tripId}/shares`;

    useEffect(() => {
        let current = true;
        fetch(url)
            .then(async (r) => {
                if (r.status === 403) return null;
                return r.ok ? (await r.json()).shares as Share[] : Promise.reject();
            })
            .then((list) => { if (!current) return; if (list) setShares(list); else setClosed(true); })
            .catch(() => { if (current) setError(true); });
        return () => { current = false; };
    }, [url, version]);

    async function send(path: string, init: RequestInit) {
        setBusy(true);
        setError(false);
        try {
            const response = await fetch(path, init);
            if (!response.ok) throw new Error();
            setVersion((v) => v + 1);
            return await response.json();
        } catch {
            setError(true);
            return null;
        } finally {
            setBusy(false);
        }
    }
    const body = (method: string, value: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

    async function create() {
        setCopied(false);
        const data = await send(url, body('POST', { expiry }));
        if (data?.token) setLink(`${window.location.origin}${locale === 'en' ? '' : `/${locale}`}/share#${data.token}`);
    }

    const when = (value: string) => new Intl.DateTimeFormat(intlLocaleFor(locale), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
    const select = (value: string, onChange: (v: string) => void, label: string, placeholder?: string) => (
        <select aria-label={label} value={value} disabled={busy} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            {placeholder && <option value="">{placeholder}</option>}
            {CHOICES.map((choice) => <option key={choice} value={choice}>{t(`expiry.${choice}`)}</option>)}
        </select>
    );

    // Hidden until the list confirms sharing is open to this account.
    if (closed || (shares === null && !error)) return null;

    return (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">{t('title')}</h3>
            <p className="text-sm text-slate-600">{t('intro')}</p>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">{t('laterFlights')}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {select(expiry, setExpiry, t('expiresLabel'))}
                <Button type="button" disabled={busy} onClick={create}>{t('create')}</Button>
            </div>
            {link && (
                <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 p-3">
                    <p className="text-sm font-semibold text-slate-900">{t('copyNow')}</p>
                    <input readOnly value={link} aria-label={t('linkLabel')} onFocus={(e) => e.target.select()} className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-sm" />
                    <Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false))}>
                        {copied ? t('copied') : t('copy')}
                    </Button>
                </div>
            )}
            {shares && shares.length > 0 && (
                <ul className="divide-y divide-slate-100">
                    {shares.map((share) => (
                        <li key={share.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                            <span className="text-slate-700">{t('active', { created: when(share.createdAt), expires: when(share.expiresAt) })}</span>
                            <span className="flex items-center gap-2">
                                {select('', (value) => { if (value) send(url, body('PATCH', { shareId: share.id, expiry: value })); }, t('changeExpiry'), t('changeExpiry'))}
                                <button type="button" disabled={busy} className="font-semibold text-red-700 underline disabled:opacity-50"
                                    onClick={() => { setLink(null); send(`${url}?shareId=${encodeURIComponent(share.id)}`, { method: 'DELETE' }); }}>
                                    {t('revoke')}
                                </button>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            {shares && shares.length === 0 && <p className="text-sm text-slate-500">{t('none')}</p>}
            {error && <p role="alert" className="text-sm text-red-700">{t('failed')}</p>}
        </div>
    );
}
