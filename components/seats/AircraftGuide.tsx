'use client';

import { useState } from 'react';
import { PriorityPicker } from '@/components/seats/PriorityPicker';
import { SeatSchematic } from '@/components/seats/SeatSchematic';
import { matchPriority } from '@/lib/seats/advisor';
import type { Aircraft, AvoidZone, Priority } from '@/lib/seats/types';

function ZoneList({ title, prefix, zones, highlighted, className }: {
    title: string; prefix: 'B' | 'A'; zones: Array<AvoidZone & { tradeoff?: string }>; highlighted: string[]; className: string;
}) {
    return (
        <section>
            <h2 className="mb-3 text-xl font-bold text-slate-900">{title}</h2>
            <ul className="space-y-3">
                {zones.map((z, i) => (
                    <li key={z.id} className={`rounded-xl border p-4 ${highlighted.includes(z.id) ? 'border-sky-600 bg-sky-50 ring-2 ring-sky-600' : className}`}>
                        <h3 className="font-bold text-slate-900">{prefix}{i + 1}. {z.title}</h3>
                        <p className="mt-1 text-sm text-slate-700">{z.reason}</p>
                        {z.tradeoff && <p className="mt-1 text-sm text-slate-600"><strong>Trade-off:</strong> {z.tradeoff}</p>}
                    </li>
                ))}
            </ul>
        </section>
    );
}

export function AircraftGuide({ aircraft }: { aircraft: Aircraft }) {
    const [priority, setPriority] = useState<Priority | null>(null);
    const match = priority ? matchPriority(aircraft, priority) : null;
    const highlighted = match?.zones.map((z) => z.id) ?? [];

    return (
        <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-3 text-xl font-bold text-slate-900">What matters most to you?</h2>
                <PriorityPicker value={priority} onChange={setPriority} />
                <div aria-live="polite" className="mt-3 text-sm text-slate-700">
                    {!match && <p>Pick a priority to highlight the matching zones.</p>}
                    {match && (
                        <>
                            <p className="font-semibold">
                                {match.availability === 'NONE'
                                    ? `The typical ${aircraft.name} cabin has no zone that gives you this.`
                                    : `Look at: ${match.zones.map((z) => z.title).join(', ')}.`}
                            </p>
                            {match.availability === 'UPGRADE_ONLY' && <p>Not usually available in economy on this type: it needs a higher cabin.</p>}
                            <p className="mt-1">{match.tradeoff}</p>
                            {match.zones.map((z) => <p key={z.id} className="mt-1"><strong>{z.title}:</strong> {z.tradeoff}</p>)}
                        </>
                    )}
                </div>
            </section>
            <div className="grid items-start gap-6 lg:grid-cols-2">
                <SeatSchematic aircraft={aircraft} highlighted={highlighted} />
                <div className="space-y-8">
                    <ZoneList title="Best zones" prefix="B" zones={aircraft.bestZones} highlighted={highlighted} className="border-emerald-200 bg-emerald-50" />
                    <ZoneList title="Zones to avoid" prefix="A" zones={aircraft.avoidZones} highlighted={[]} className="border-rose-200 bg-rose-50" />
                </div>
            </div>
        </div>
    );
}
