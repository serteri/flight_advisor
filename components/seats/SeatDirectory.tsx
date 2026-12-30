'use client';

import { useState } from 'react';
import { Link } from '@/i18n/routing';
import { filterSeatMaps } from '@/lib/seats/advisor';
import { CABIN_LABEL } from '@/lib/seats/labels';
import { SEAT_MAPS } from '@/lib/seats/layouts';

const AIRLINES = [...new Set(SEAT_MAPS.map((m) => m.airline))].sort();
const AIRCRAFT_TYPES = [...new Set(SEAT_MAPS.map((m) => m.aircraft))].sort();
const FIELD = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';

export function SeatDirectory() {
    const [airline, setAirline] = useState('');
    const [aircraft, setAircraft] = useState('');
    const maps = filterSeatMaps(SEAT_MAPS, airline, aircraft);

    const select = (label: string, value: string, options: string[], onChange: (v: string) => void) => (
        <label className="block text-sm font-semibold text-slate-700">{label}
            <select value={value} onChange={(e) => onChange(e.target.value)} className={FIELD}>
                <option value="">All</option>
                {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
        </label>
    );

    return (
        <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
                {select('Airline', airline, AIRLINES, setAirline)}
                {select('Aircraft', aircraft, AIRCRAFT_TYPES, setAircraft)}
            </div>
            {maps.length === 0 && <p className="text-slate-500">No seat map for that combination yet.</p>}
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {maps.map((m) => (
                    <li key={m.slug}>
                        <Link href={`/seats/${m.slug}`} className="block h-full rounded-2xl border border-slate-200 bg-white p-5 hover:border-sky-400">
                            <span className="inline-block rounded bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">{m.airlineCode}</span>
                            <span className="ml-2 text-sm font-semibold text-slate-700">{m.airline}</span>
                            <span className="mt-2 block text-lg font-bold text-slate-900">{m.aircraft}</span>
                            <span className="block text-sm text-slate-600">{m.variantLabel}</span>
                            <span className="mt-2 block text-2xl font-extrabold text-sky-800">{m.totalSeats} seats</span>
                            <span className="block text-xs text-slate-500">{m.cabins.map((c) => `${c.seats} ${CABIN_LABEL[c.code]}`).join(' · ')}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
