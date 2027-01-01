'use client';

import { FlightDataAttribution } from '@/components/FlightDataAttribution';
import { useCallback, useEffect, useMemo, useState } from 'react';
import StatusBadge from '@/components/ops/StatusBadge';
import AddFlightModal, { type AddResult } from '@/components/ops/AddFlightModal';
import { addDays, describeDelta, effectiveArrival, localDateIn, type OpsStatus } from '@/lib/ops/status';

interface Flight {
    id: string; flightNumber: string; flightDate: string; guestName: string | null; driverName: string | null;
    pickupNote: string | null; origin: string | null; destination: string | null;
    scheduledArrival: string | null; estimatedArrival: string | null; status: OpsStatus;
    terminal: string | null; gate: string | null; delayMinutes: number | null; shareToken: string; lastCheckedAt: string | null;
    nextCheckAt: string | null; refreshAvailableAt: string | null; lastAlertedAt: string | null;
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const clock = (d: Date) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);

export default function ArrivalsBoard() {
    const [flights, setFlights] = useState<Flight[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [copied, setCopied] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState<string | null>(null);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/ops/flights?tz=${encodeURIComponent(timeZone())}`, { cache: 'no-store' });
            if (res.status === 401) { window.location.assign('/login?callbackUrl=/ops'); return; }
            if (!res.ok) throw new Error();
            setFlights((await res.json()).flights);
            setError(null);
        } catch {
            setError('Could not load the arrivals board.');
        }
    }, []);
    useEffect(() => { void load(); }, [load]);

    const groups = useMemo(() => {
        const zone = timeZone();
        const today = localDateIn(new Date(), zone) ?? '';
        const by = new Map<string, Flight[]>();
        for (const f of flights ?? []) {
            const when = effectiveArrival({ flightDate: f.flightDate, scheduledArrival: f.scheduledArrival ? new Date(f.scheduledArrival) : null, estimatedArrival: f.estimatedArrival ? new Date(f.estimatedArrival) : null });
            const day = (f.estimatedArrival || f.scheduledArrival) ? localDateIn(when, zone) ?? f.flightDate : f.flightDate;
            by.set(day, [...(by.get(day) ?? []), f]);
        }
        return [today, addDays(today, 1)].map((day, i) => ({ label: i === 0 ? 'Today' : 'Tomorrow', day, rows: by.get(day) ?? [] }));
    }, [flights]);

    async function copyLink(f: Flight) {
        const url = `${window.location.origin}/ops/share/${f.shareToken}`;
        try {
            await navigator.clipboard.writeText(url);
        } catch {
            window.prompt('Copy the driver link:', url);
        }
        setCopied(f.id);
        setTimeout(() => setCopied((c) => (c === f.id ? null : c)), 2000);
    }

    async function remove(f: Flight) {
        if (!window.confirm(`Remove ${f.flightNumber}${f.guestName ? ` (${f.guestName})` : ''}? Its driver link stops working.`)) return;
        const res = await fetch(`/api/ops/flights/${encodeURIComponent(f.id)}`, { method: 'DELETE' });
        if (res.ok) await load(); else setError('Could not remove the flight.');
    }

    async function refresh(f: Flight) {
        setRefreshing(f.id);
        setError(null);
        try {
            const res = await fetch(`/api/ops/flights/${encodeURIComponent(f.id)}/refresh`, { method: 'POST' });
            if (res.status === 401) { window.location.assign('/login?callbackUrl=/ops'); return; }
            const data = await res.json().catch(() => ({}));
            if (res.status === 429) setNotice(data.error || 'Refreshed a moment ago. Try again in a few minutes.');
            else if (!res.ok) setError(data.error || 'Could not refresh the flight.');
            else setNotice(data.outcome?.facts === 'UNCHANGED_PROVIDER_ISSUE' ? 'Live flight data is unavailable right now. Showing the last known times.' : null);
            await load();
        } catch {
            setError('Network problem. Please try again.');
        } finally {
            setRefreshing(null);
        }
    }

    function added(r: AddResult) {
        setAdding(false);
        setNotice(r.lookup === 'VERIFIED' ? null
            : r.lookup === 'NOT_PUBLISHED' ? 'Added. This flight is not in the schedule yet, so it shows as not verified.'
            : 'Added, but live flight data is unavailable right now, so it shows as not verified.');
        void load();
    }

    return (
        <div className="mx-auto max-w-5xl px-4 py-6">
            <div className="flex items-center justify-between gap-3">
                <h1 className="text-2xl font-bold text-slate-900">Arrivals board</h1>
                <button onClick={() => setAdding(true)} className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800">+ Add guest flight</button>
            </div>
            {notice && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{notice}</p>}
            {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {flights === null && !error && <p className="mt-8 text-slate-500">Loading…</p>}

            {flights !== null && groups.map((g) => (
                <section key={g.day} className="mt-6">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{g.label} <span className="font-normal normal-case">{g.day}</span></h2>
                    {g.rows.length === 0 ? (
                        <p className="mt-2 rounded-lg border border-dashed border-slate-300 p-4 text-slate-500">No guest flights.</p>
                    ) : (
                        <ul className="mt-2 space-y-3">
                            {g.rows.map((f) => {
                                const eta = f.estimatedArrival || f.scheduledArrival;
                                const delta = describeDelta(f.delayMinutes);
                                return (
                                    <li key={f.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                            <div className="w-16 text-2xl font-bold tabular-nums text-slate-900">{eta ? clock(new Date(eta)) : '--:--'}</div>
                                            <div className="min-w-0 flex-1">
                                                <div className="font-semibold text-slate-900">{f.flightNumber}{f.origin && f.destination ? <span className="font-normal text-slate-500"> · {f.origin} → {f.destination}</span> : null}</div>
                                                <div className="truncate text-sm text-slate-600">{f.guestName || 'Guest'}{f.driverName ? ` · Driver: ${f.driverName}` : ''}</div>
                                            </div>
                                            <div className="text-right">
                                                <StatusBadge status={f.status} />
                                                {delta && f.status !== 'UNKNOWN' && <div className="mt-1 text-xs text-slate-600">{delta}</div>}
                                            </div>
                                        </div>
                                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm text-slate-600">
                                            <span>
                                                {f.terminal ? `Terminal ${f.terminal}` : 'Terminal -'}{f.gate ? ` · Gate ${f.gate}` : ''}
                                                <span className="block text-xs text-slate-500">
                                                    {f.lastCheckedAt ? `Checked ${clock(new Date(f.lastCheckedAt))}` : 'Not checked yet'}
                                                    {f.nextCheckAt ? ` · next check ${clock(new Date(f.nextCheckAt))}` : (f.status === 'LANDED' || f.status === 'CANCELLED') ? ' · monitoring finished' : ''}
                                                </span>
                                            </span>
                                            <span className="flex gap-2">
                                                {f.status !== 'LANDED' && f.status !== 'CANCELLED' && (() => {
                                                    const wait = f.refreshAvailableAt ? new Date(f.refreshAvailableAt).getTime() - now : 0;
                                                    return (
                                                        <button
                                                            onClick={() => refresh(f)}
                                                            disabled={refreshing === f.id || wait > 0}
                                                            title={wait > 0 ? `Available again at ${clock(new Date(f.refreshAvailableAt!))}` : 'Check this flight now'}
                                                            className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                                                        >{refreshing === f.id ? 'Refreshing…' : 'Refresh Now'}</button>
                                                    );
                                                })()}
                                                <button onClick={() => copyLink(f)} className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-50">{copied === f.id ? 'Copied ✓' : 'Copy Driver Link'}</button>
                                                <button onClick={() => remove(f)} aria-label={`Remove ${f.flightNumber}`} className="rounded-md px-3 py-1.5 font-medium text-red-700 hover:bg-red-50">Remove</button>
                                            </span>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            ))}
            <FlightDataAttribution className="mt-6 text-xs text-slate-500" />
            {adding && <AddFlightModal onClose={() => setAdding(false)} onAdded={added} />}
        </div>
    );
}
