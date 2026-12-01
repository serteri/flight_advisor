'use client';

import { useState } from 'react';
import { PriorityPicker } from '@/components/seats/PriorityPicker';
import { Link } from '@/i18n/routing';
import { PRIORITIES, economyLayouts, filterAircraft, rankForPriority, type DirectoryFilters } from '@/lib/seats/advisor';
import { AIRCRAFT } from '@/lib/seats/aircraft';
import { BODY_LABEL, RANGE_LABEL } from '@/lib/seats/labels';
import type { Priority } from '@/lib/seats/types';

const FIELD = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-sky-500 focus:outline-none';
const MANUFACTURERS = [...new Set(AIRCRAFT.map((a) => a.manufacturer))].sort();
const LAYOUTS = [...new Set(AIRCRAFT.flatMap(economyLayouts))].sort();
const NO_FILTERS: Required<DirectoryFilters> = { query: '', manufacturer: 'ALL', bodyType: 'ALL', layout: 'ALL' };

export function SeatDirectory() {
    const [filters, setFilters] = useState(NO_FILTERS);
    const [priority, setPriority] = useState<Priority | null>(null);
    const set = <K extends keyof typeof NO_FILTERS>(key: K, value: (typeof NO_FILTERS)[K]) =>
        setFilters((current) => ({ ...current, [key]: value }));

    const filtered = filterAircraft(AIRCRAFT, filters);
    const results = priority
        ? rankForPriority(filtered, priority)
        : filtered.map((aircraft) => ({ aircraft, match: null }));

    return (
        <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-1 text-xl font-bold text-slate-900">Quick seat advisor</h2>
                <p className="mb-3 text-sm text-slate-600">Pick a priority to see where to sit on each aircraft.</p>
                <PriorityPicker value={priority} onChange={setPriority} />
                <p aria-live="polite" className="mt-3 text-sm text-slate-700">{PRIORITIES.find((p) => p.id === priority)?.tradeoff}</p>
            </section>

            <form onSubmit={(e) => e.preventDefault()} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm font-medium text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
                <label>Search aircraft
                    <input type="search" value={filters.query} onChange={(e) => set('query', e.target.value)} placeholder="e.g. 787 or A350" className={FIELD} />
                </label>
                <label>Manufacturer
                    <select value={filters.manufacturer} onChange={(e) => set('manufacturer', e.target.value as typeof filters.manufacturer)} className={FIELD}>
                        <option value="ALL">All manufacturers</option>
                        {MANUFACTURERS.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                </label>
                <label>Body type
                    <select value={filters.bodyType} onChange={(e) => set('bodyType', e.target.value as typeof filters.bodyType)} className={FIELD}>
                        <option value="ALL">All body types</option>
                        <option value="WIDEBODY">{BODY_LABEL.WIDEBODY}</option>
                        <option value="NARROWBODY">{BODY_LABEL.NARROWBODY}</option>
                    </select>
                </label>
                <label>Economy layout
                    <select value={filters.layout} onChange={(e) => set('layout', e.target.value)} className={FIELD}>
                        <option value="ALL">Any layout</option>
                        {LAYOUTS.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                </label>
            </form>

            <div className="flex flex-wrap items-center gap-4 text-sm">
                <p aria-live="polite" className="text-slate-600">{results.length} of {AIRCRAFT.length} aircraft</p>
                {results.length < AIRCRAFT.length && (
                    <button type="button" onClick={() => setFilters(NO_FILTERS)} className="font-semibold text-sky-700">Clear filters</button>
                )}
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {results.map(({ aircraft, match }) => {
                    const economy = aircraft.cabins.find((c) => c.class === 'ECONOMY')!;
                    return (
                        <li key={aircraft.slug}>
                            <Link href={`/seats/${aircraft.slug}`} className="block h-full rounded-xl border border-slate-200 bg-white p-4 hover:border-sky-400">
                                <span className="block text-lg font-bold text-slate-900">{aircraft.name}</span>
                                <span className="block text-xs text-slate-500">{BODY_LABEL[aircraft.bodyType]} · {RANGE_LABEL[aircraft.typicalRange]}</span>
                                <span className="mt-2 block text-sm text-slate-700">
                                    Economy {economyLayouts(aircraft).join(' / ')} · about {economy.widthInches[0]}–{economy.widthInches[1]}″ wide
                                </span>
                                {match && (
                                    <span className={`mt-2 block rounded-lg p-2 text-sm ${match.availability === 'ECONOMY' ? 'bg-sky-50 text-sky-900' : 'bg-amber-50 text-amber-900'}`}>
                                        {match.availability === 'NONE'
                                            ? 'No typical zone for this priority'
                                            : `${match.availability === 'UPGRADE_ONLY' ? 'Higher cabin only: ' : ''}${match.zones.map((z) => z.title).join(', ')}`}
                                    </span>
                                )}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
