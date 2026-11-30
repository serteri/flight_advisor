'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';

const INPUT = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none';

const localToday = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export function AddFlightModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaving(true);
        setError(null);
        try {
            const response = await fetch('/api/ops/flights', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
            });
            if (response.ok) {
                onAdded();
                return;
            }
            const body = await response.json().catch(() => null);
            setError(response.status === 401 ? 'Your session has ended. Please sign in again.' : body?.error ?? 'Could not add the flight.');
        } catch {
            setError('Network error. Please try again.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="add-flight-title"
                className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-6 shadow-xl"
            >
                <h2 id="add-flight-title" className="text-lg font-bold">Add guest flight</h2>
                <form onSubmit={submit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm font-medium text-slate-700">
                    <label>Flight number
                        <input name="flightNumber" required maxLength={12} placeholder="TK1999" autoFocus className={`${INPUT} uppercase`} />
                    </label>
                    <label>Arrival date
                        <input name="flightDate" type="date" required defaultValue={localToday()} className={INPUT} />
                    </label>
                    <label>Guest name
                        <input name="guestName" required maxLength={80} className={INPUT} />
                    </label>
                    <label>Arrival airport <span className="font-normal text-slate-400">(optional)</span>
                        <input name="arrivalAirport" maxLength={3} pattern="[A-Za-z]{3}" placeholder="LHR" className={`${INPUT} uppercase`} />
                    </label>
                    <label>Driver name <span className="font-normal text-slate-400">(optional)</span>
                        <input name="driverName" maxLength={80} className={INPUT} />
                    </label>
                    <label>Driver phone <span className="font-normal text-slate-400">(optional)</span>
                        <input name="driverPhone" type="tel" maxLength={40} className={INPUT} />
                    </label>
                    <label className="sm:col-span-2">Pickup note <span className="font-normal text-slate-400">(shown to the driver)</span>
                        <textarea name="pickupNote" maxLength={500} rows={3} className={INPUT} />
                    </label>
                    {error && <p role="alert" className="sm:col-span-2 text-red-700">{error}</p>}
                    <div className="sm:col-span-2 flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={saving}>{saving ? 'Looking up flight…' : 'Add flight'}</Button>
                    </div>
                </form>
            </div>
        </div>
    );
}
