'use client';

import { useMemo, useState } from 'react';
import { translator, type ToolDict } from '@/lib/i18n/toolText/translate';
import { matchSeats, PRIORITIES, PRIORITY_INFO, windowIds, type Priority } from '@/lib/seats/advisor';
import { CABIN_LABEL, FLAG_LABEL } from '@/lib/seats/labels';
import { allSeats, findSeatMap, type Seat, type Segment } from '@/lib/seats/layouts';

function seatColor(seat: Seat): string {
    if (seat.flags.includes('avoidSeat')) return 'border-red-500 bg-red-200';
    if (seat.flags.includes('exitRow') || seat.flags.includes('bestSeat')) return 'border-emerald-600 bg-emerald-300';
    if (seat.flags.includes('bulkhead') || seat.flags.includes('limitedRecline')) return 'border-amber-500 bg-amber-200';
    return 'border-slate-400 bg-slate-100';
}

// Each block gets a fixed share of the width so columns line up down the cabin.
const GRID = 'grid grid-cols-[1fr_1.25rem_1.3fr_1.25rem_1fr] items-center sm:grid-cols-[1fr_1.75rem_1.3fr_1.75rem_1fr]';

export function SeatMapView({ slug, dict }: { slug: string; dict?: ToolDict }) {
    const tx = translator(dict);
    const map = findSeatMap(slug)!;
    const [priority, setPriority] = useState<Priority | null>(null);
    const [pinned, setPinned] = useState<string | null>(null);
    const [hovered, setHovered] = useState<string | null>(null);
    const seats = useMemo(() => new Map(allSeats(map).map((s) => [s.id, s])), [map]);
    const matches = useMemo(() => (priority ? matchSeats(map, priority) : null), [map, priority]);
    const seat = seats.get(hovered ?? pinned ?? '');
    const cabin = seat && map.cabins.find((c) => c.code === seat.cabin);
    const { startRow, endRow } = map.wingSpan;

    const button = (s: Seat) => (
        <button
            key={s.id} type="button" title={s.id}
            aria-label={`${tx('Seat {id}', { id: s.id })}${s.flags.length ? `, ${s.flags.map((f) => tx(FLAG_LABEL[f])).join(', ')}` : ''}`}
            aria-pressed={pinned === s.id}
            onClick={() => setPinned(s.id)}
            onMouseEnter={() => setHovered(s.id)} onMouseLeave={() => setHovered(null)} onFocus={() => setPinned(s.id)}
            className={`h-9 min-w-0 flex-1 max-w-9 rounded-t-md border text-xs lg:h-6 lg:max-w-7 lg:text-[10px] font-semibold text-slate-800 ${seatColor(s)} ${matches ? (matches.has(s.id) ? 'ring-2 ring-sky-600' : 'opacity-25') : ''} ${pinned === s.id ? 'outline outline-2 outline-slate-900' : ''}`}
        >
            {s.letter}
        </button>
    );

    const segment = (part: Segment, index: number) => {
        if (part.type === 'door') {
            return (
                <div key={index} className="flex justify-between py-1 text-[10px] font-bold uppercase text-orange-700">
                    <span className="rounded-r bg-orange-200 px-1.5">◀ {tx('Exit')}</span>
                    <span className="rounded-l bg-orange-200 px-1.5">{tx('Exit')} ▶</span>
                </div>
            );
        }
        if (part.type === 'service') {
            return (
                <div key={index} className="flex justify-center gap-1 px-4 py-1 text-xs">
                    {Array.from({ length: part.lavatories }, (_, i) => (
                        <span key={i} className="rounded bg-sky-200 px-2 py-1" title={tx('Lavatory')}>🚻<span className="sr-only">{tx('Lavatory')}</span></span>
                    ))}
                    {part.galley && <span className="rounded bg-slate-300 px-3 py-1 font-semibold text-slate-700">{tx('Galley')}</span>}
                </div>
            );
        }
        if (part.type === 'cabin') {
            return (
                <div key={index} className="px-2.5 pb-1 pt-3 sm:px-4">
                    <p className="text-center text-xs font-bold uppercase tracking-wide text-slate-500">{tx(CABIN_LABEL[part.cabin])}</p>
                    <div className={`${GRID} text-[11px] font-bold text-slate-500`} aria-hidden="true">
                        {part.columns.map((block, i) => (
                            <div key={i} className="flex justify-center gap-0.5" style={{ gridColumn: i * 2 + 1 }}>
                                {block.map((letter) => <span key={letter} className="min-w-0 max-w-7 flex-1 text-center">{letter}</span>)}
                            </div>
                        ))}
                    </div>
                </div>
            );
        }
        const { row } = part;
        const overWing = row.rowNumber >= startRow && row.rowNumber <= endRow;
        return (
            <div key={index} className="relative px-2.5 py-0.5 sm:px-4" data-row={row.rowNumber}>
                {overWing && (
                    <>
                        <span className="absolute inset-y-0 left-0 w-2.5 bg-slate-400" title={tx('Over the wing')} />
                        <span className="absolute inset-y-0 right-0 w-2.5 bg-slate-400" title={tx('Over the wing')} />
                    </>
                )}
                <div className={GRID}>
                    {row.blocks.map((block, i) => (
                        <div key={i} className="row-start-1 flex justify-center gap-0.5" style={{ gridColumn: i * 2 + 1 }}>{block.map(button)}</div>
                    ))}
                    {[2, 4].map((column) => (
                        <span key={column} className="row-start-1 text-center text-[10px] tabular-nums text-slate-500" style={{ gridColumn: column }}>{row.rowNumber}</span>
                    ))}
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label={tx('Highlight seats by priority')}>
                {PRIORITIES.map((p) => (
                    <button
                        key={p} type="button" aria-pressed={priority === p}
                        onClick={() => setPriority(priority === p ? null : p)}
                        className={`rounded-full border px-4 py-2 text-sm font-semibold ${priority === p ? 'border-sky-700 bg-sky-700 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
                    >
                        {tx(PRIORITY_INFO[p].label)}
                    </button>
                ))}
            </div>
            {priority && (
                <p aria-live="polite" className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-slate-800">
                    <strong>{tx('{n} seats match.', { n: matches!.size })}</strong> {tx(PRIORITY_INFO[priority].tradeOff)}
                </p>
            )}
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                <li><span className="mr-1 inline-block h-3 w-3 rounded-sm bg-emerald-300" />{tx('Extra legroom / good pick')}</li>
                <li><span className="mr-1 inline-block h-3 w-3 rounded-sm bg-amber-200" />{tx('Bulkhead or limited recline')}</li>
                <li><span className="mr-1 inline-block h-3 w-3 rounded-sm bg-red-200" />{tx('Next to a lavatory')}</li>
                <li><span className="mr-1 inline-block h-3 w-3 bg-slate-400" />{tx('Wing')}</li>
            </ul>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
                <div className="mx-auto w-full max-w-md overflow-hidden rounded-t-[10rem] rounded-b-[5rem] border-2 border-slate-300 bg-white pb-16 pt-24">
                    <p className="pb-3 text-center text-xs font-bold uppercase text-slate-400">{tx('Front · Cockpit')}</p>
                    {map.segments.map(segment)}
                </div>

                {/* Bottom sheet on phones, side panel on wide screens. */}
                <aside
                    aria-live="polite"
                    className={`${seat ? 'fixed inset-x-2 bottom-2 z-40' : 'hidden'} max-h-[45vh] overflow-y-auto rounded-2xl border border-slate-300 bg-white p-4 shadow-xl lg:sticky lg:inset-auto lg:top-24 lg:block lg:h-fit lg:shadow-sm`}
                >
                    {!seat || !cabin ? (
                        <p className="text-sm text-slate-500">{tx('Hover or tap a seat to inspect it.')}</p>
                    ) : (
                        <>
                            <div className="flex items-start justify-between gap-3">
                                <h2 className="text-2xl font-extrabold text-slate-900">{tx('Seat {id}', { id: seat.id })}</h2>
                                <button type="button" onClick={() => { setPinned(null); setHovered(null); }} className="text-sm font-semibold text-slate-500 underline">{tx('Close')}</button>
                            </div>
                            <p className="text-sm text-slate-600">{tx(CABIN_LABEL[seat.cabin])} · {cabin.layout} · {tx('pitch {pitch}', { pitch: tx(cabin.pitch) })} · {tx('width {width}', { width: tx(cabin.width) })}</p>
                            <ul className="mt-3 space-y-2 text-sm text-slate-800">
                                {windowIds(map).has(seat.id) && <li>{tx('Window seat.')}</li>}
                                {seat.blockSize === 2 && <li>{tx('One of a two-seat block.')}</li>}
                                {seat.row >= startRow && seat.row <= endRow && <li>{tx('Over the wing: usually steadier, with a partly blocked view.')}</li>}
                                {seat.flags.length > 0 && <li className="font-bold">{seat.flags.map((f) => tx(FLAG_LABEL[f])).join(' · ')}</li>}
                                {[...new Set(seat.notes)].map((note) => <li key={note}>{tx(note)}</li>)}
                                {seat.notes.length === 0 && <li>{tx('A standard seat: nothing special flagged.')}</li>}
                            </ul>
                        </>
                    )}
                </aside>
            </div>
        </div>
    );
}
