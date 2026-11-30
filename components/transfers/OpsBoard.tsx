'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Plane, Plus, Trash2 } from 'lucide-react';
import { AddFlightModal } from '@/components/transfers/AddFlightModal';
import { AutoRefresh } from '@/components/transfers/AutoRefresh';
import { StatusBadge } from '@/components/transfers/StatusBadge';
import { Button } from '@/components/ui/button';
import type { OpsStatus } from '@/lib/transfers/status';

// Pre-formatted on the server so server and client render the same times.
export interface BoardRow {
    id: string;
    bucket: 'TODAY' | 'TOMORROW' | 'LATER';
    flightNumber: string;
    route: string;
    guestName: string;
    driverName: string | null;
    driverPhone: string | null;
    pickupNote: string | null;
    arrivalDay: string;
    arrivalTime: string;
    scheduledTime: string;
    delay: string;
    status: OpsStatus | null;
    terminal: string | null;
    gate: string | null;
    sharePath: string;
    lastChecked: string | null;
    nextCheck: string | null;
    alert: string | null;
    /** Expected arrival (epoch ms) while still being monitored, else null. */
    liveArrival: number | null;
}

const SECTIONS: Array<{ bucket: BoardRow['bucket']; title: string; empty: string | null }> = [
    { bucket: 'TODAY', title: 'Today', empty: 'No arrivals today.' },
    { bucket: 'TOMORROW', title: 'Tomorrow', empty: 'No arrivals tomorrow.' },
    { bucket: 'LATER', title: 'Later', empty: null },
];

export function OpsBoard({ rows }: { rows: BoardRow[] }) {
    const router = useRouter();
    const [adding, setAdding] = useState(false);
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const close = useCallback(() => setAdding(false), []);

    async function copyLink(row: BoardRow) {
        const url = `${window.location.origin}${row.sharePath}`;
        try {
            await navigator.clipboard.writeText(url);
            setCopiedId(row.id);
            setTimeout(() => setCopiedId((current) => (current === row.id ? null : current)), 2000);
        } catch {
            window.prompt('Copy the driver link:', url);
        }
    }

    async function remove(row: BoardRow) {
        if (!window.confirm(`Remove ${row.flightNumber} for ${row.guestName}? The driver link will stop working.`)) return;
        setError(null);
        const response = await fetch(`/api/ops/flights/${encodeURIComponent(row.id)}`, { method: 'DELETE' }).catch(() => null);
        if (response?.ok) router.refresh();
        else setError('Could not remove the flight. Please try again.');
    }

    return (
        <div className="min-h-screen bg-slate-50">
            <AutoRefresh arrivals={rows.flatMap((r) => (r.liveArrival === null ? [] : [r.liveArrival]))} />
            <header className="border-b bg-white">
                <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-4">
                    <div>
                        <p className="flex items-center gap-2 text-xs font-semibold text-sky-700">
                            <Plane size={14} /> FlightAgent Transfers
                        </p>
                        <h1 className="text-xl font-bold">Arrivals board</h1>
                    </div>
                    <Button onClick={() => setAdding(true)}><Plus size={16} className="mr-1" /> Add Guest Flight</Button>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-4 py-6 space-y-8">
                <p className="text-sm text-slate-500">
                    Times are local to the arrival airport. Flights are rechecked automatically around arrival, and
                    changes are emailed to your account address. Data is as of the “checked” time on each row.
                </p>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

                {SECTIONS.map((section) => {
                    const items = rows.filter((r) => r.bucket === section.bucket);
                    if (items.length === 0 && !section.empty) return null;
                    return (
                        <section key={section.bucket}>
                            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">{section.title}</h2>
                            {items.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">{section.empty}</p>
                            ) : (
                                <ul className="space-y-3">
                                    {items.map((row) => (
                                        <li key={row.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                            <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                                                <div className="w-28">
                                                    <p className="text-2xl font-bold tabular-nums">{row.arrivalTime}</p>
                                                    <p className="text-xs text-slate-500">{row.arrivalDay} · sched. {row.scheduledTime}</p>
                                                </div>
                                                <div className="flex-1 min-w-[14rem]">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="font-semibold">{row.guestName}</span>
                                                        <StatusBadge status={row.status} />
                                                        <span className="text-xs text-slate-500">{row.delay}</span>
                                                    </div>
                                                    <p className="mt-1 text-sm text-slate-600">
                                                        {row.flightNumber} · {row.route} · Terminal {row.terminal ?? '—'} · Gate {row.gate ?? '—'}
                                                    </p>
                                                    {(row.driverName || row.driverPhone) && (
                                                        <p className="text-sm text-slate-600">
                                                            Driver: {[row.driverName, row.driverPhone].filter(Boolean).join(' · ')}
                                                        </p>
                                                    )}
                                                    {row.pickupNote && <p className="mt-1 text-sm text-slate-500 whitespace-pre-line">{row.pickupNote}</p>}
                                                    {row.alert && (
                                                        <p className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-sm text-amber-900">{row.alert}</p>
                                                    )}
                                                    {row.lastChecked && (
                                                        <p className="mt-1 text-xs text-slate-400">
                                                            Checked {row.lastChecked}
                                                            {row.nextCheck ? ` · next check ${row.nextCheck}` : ' · no further checks'}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex gap-2">
                                                    <Button variant="outline" size="sm" onClick={() => copyLink(row)}>
                                                        {copiedId === row.id ? <Check size={14} className="mr-1" /> : <Copy size={14} className="mr-1" />}
                                                        {copiedId === row.id ? 'Copied' : 'Copy Driver Link'}
                                                    </Button>
                                                    <Button variant="ghost" size="sm" onClick={() => remove(row)} aria-label={`Remove ${row.flightNumber} for ${row.guestName}`}>
                                                        <Trash2 size={14} />
                                                    </Button>
                                                </div>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    );
                })}
            </main>

            {adding && <AddFlightModal onClose={close} onAdded={() => { setAdding(false); router.refresh(); }} />}
        </div>
    );
}
