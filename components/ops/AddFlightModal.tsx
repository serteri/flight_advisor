'use client';

import { useState } from 'react';

type FieldErrors = Record<string, string>;
export interface AddResult { lookup: 'VERIFIED' | 'NOT_PUBLISHED' | 'QUOTA' | 'UNAVAILABLE' }

const todayLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const input = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base focus:border-slate-900 focus:outline-none';

export default function AddFlightModal({ onClose, onAdded }: { onClose: () => void; onAdded: (r: AddResult) => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fields, setFields] = useState<FieldErrors>({});

    async function submit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setBusy(true); setError(null); setFields({});
        const form = new FormData(e.currentTarget);
        const body = Object.fromEntries(['flightNumber', 'flightDate', 'arrivalAirport', 'guestName', 'driverName', 'driverPhone', 'pickupNote', 'alertEmail'].map((k) => [k, String(form.get(k) ?? '')]));
        try {
            const res = await fetch('/api/ops/flights', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            const data = await res.json().catch(() => ({}));
            if (res.status === 401) { window.location.assign('/login?callbackUrl=/ops'); return; }
            if (!res.ok) {
                if (data.field) setFields({ [data.field]: data.error });
                else setError(data.error || 'Could not add the flight.');
                return;
            }
            onAdded({ lookup: data.lookup });
        } catch {
            setError('Network problem. Please try again.');
        } finally {
            setBusy(false);
        }
    }

    const err = (name: string) => (fields[name] ? <p className="mt-1 text-sm text-red-700">{fields[name]}</p> : null);

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Add guest flight">
            <form onSubmit={submit} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
                <h2 className="text-xl font-bold text-slate-900">Add guest flight</h2>
                <div className="mt-4 grid grid-cols-2 gap-3">
                    <label className="text-sm font-medium text-slate-700">Flight number
                        <input name="flightNumber" required placeholder="TK1999" autoCapitalize="characters" className={input} />
                        {err('flightNumber')}
                    </label>
                    <label className="text-sm font-medium text-slate-700">Date
                        <input name="flightDate" type="date" required defaultValue={todayLocal()} className={input} />
                        {err('flightDate')}
                    </label>
                </div>
                <label className="mt-3 block text-sm font-medium text-slate-700">Arrival airport <span className="font-normal text-slate-500">(optional, for numbers with several legs)</span>
                    <input name="arrivalAirport" maxLength={3} placeholder="BNE" autoCapitalize="characters" className={input} />
                    {err('arrivalAirport')}
                </label>
                <label className="mt-3 block text-sm font-medium text-slate-700">Guest name
                    <input name="guestName" maxLength={80} className={input} />
                    {err('guestName')}
                </label>
                <div className="mt-3 grid grid-cols-2 gap-3">
                    <label className="text-sm font-medium text-slate-700">Driver
                        <input name="driverName" maxLength={80} className={input} />
                        {err('driverName')}
                    </label>
                    <label className="text-sm font-medium text-slate-700">Driver phone
                        <input name="driverPhone" type="tel" maxLength={30} className={input} />
                        {err('driverPhone')}
                    </label>
                </div>
                <p className="mt-1 text-xs text-slate-500">Driver phone in international format (+61…) to also text the driver on changes.</p>
                <label className="mt-3 block text-sm font-medium text-slate-700">Alert email <span className="font-normal text-slate-500">(optional, defaults to your account email)</span>
                    <input name="alertEmail" type="email" maxLength={254} className={input} />
                    {err('alertEmail')}
                </label>
                <label className="mt-3 block text-sm font-medium text-slate-700">Pickup note
                    <textarea name="pickupNote" maxLength={300} rows={2} placeholder="Meet at arrivals, sign: SMITH" className={input} />
                    {err('pickupNote')}
                </label>
                {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
                <div className="mt-5 flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 font-medium text-slate-700 hover:bg-slate-100">Cancel</button>
                    <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-5 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-60">{busy ? 'Adding…' : 'Add flight'}</button>
                </div>
            </form>
        </div>
    );
}
