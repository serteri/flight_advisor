import { areaCovers } from '@/lib/seats/advisor';
import type { Aircraft, SchematicBlock } from '@/lib/seats/types';

type Tone = 'plain' | 'best' | 'avoid' | 'match';

// A symbol as well as a colour, so the zones read without colour vision.
const TONE: Record<Tone, { className: string; mark: string; label: string }> = {
    match: { className: 'border-sky-700 bg-sky-600 text-white', mark: '★', label: 'Matches your priority' },
    best: { className: 'border-emerald-600 bg-emerald-200 text-emerald-900', mark: '✓', label: 'Best zone' },
    avoid: { className: 'border-rose-500 bg-rose-200 text-rose-900', mark: '✕', label: 'Avoid if you can' },
    plain: { className: 'border-slate-300 bg-slate-100 text-transparent', mark: '', label: 'Standard seat' },
};

type SeatBlock = Extract<SchematicBlock, { kind: 'SEATS' }>;

function Block({ aircraft, block, highlighted }: { aircraft: Aircraft; block: SeatBlock; highlighted: string[] }) {
    const groups = block.layout.split('-').map(Number);
    const here = [
        ...aircraft.bestZones.map((z, i) => ({ tag: `B${i + 1}`, zone: z, tone: highlighted.includes(z.id) ? 'match' as const : 'best' as const })),
        ...aircraft.avoidZones.map((z, i) => ({ tag: `A${i + 1}`, zone: z, tone: 'avoid' as const })),
    ].filter(({ zone }) => zone.area.section === block.id);

    const tone = (row: number, group: number, index: number): Tone => {
        const covering = here.filter(({ zone }) => areaCovers(zone.area, block, row, { block: group, index }));
        return (['match', 'avoid', 'best'] as const).find((t) => covering.some((c) => c.tone === t)) ?? 'plain';
    };

    return (
        <li className={`rounded-lg p-1 sm:p-2 ${block.exit ? 'border-2 border-dashed border-amber-500 bg-amber-50' : ''}`}>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-semibold text-slate-700">{block.label} · {block.layout}</span>
                <span className="flex gap-1">
                    {here.map(({ tag, zone, tone: t }) => (
                        <span key={tag} title={zone.title} className={`rounded border px-1 font-bold ${TONE[t].className}`}>{tag}</span>
                    ))}
                </span>
            </div>
            <div aria-hidden="true" className="space-y-1">
                {Array.from({ length: block.rows }, (_, row) => (
                    <div key={row} className="flex justify-center gap-3 sm:gap-5">
                        {groups.map((size, group) => (
                            <div key={group} className="flex gap-0.5">
                                {Array.from({ length: size }, (_, index) => {
                                    const t = tone(row, group, index);
                                    return (
                                        <span key={index} className={`flex h-5 w-5 items-center justify-center rounded-t-md border text-[10px] font-bold sm:h-6 sm:w-6 ${TONE[t].className}`}>
                                            {TONE[t].mark}
                                        </span>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                ))}
            </div>
        </li>
    );
}

/** Representative nose-to-tail zone drawing. Not a seat map: no real row numbers. */
export function SeatSchematic({ aircraft, highlighted = [] }: { aircraft: Aircraft; highlighted?: string[] }) {
    return (
        <figure className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
            <ul className="mb-3 flex flex-wrap gap-3 text-xs text-slate-600">
                {(['match', 'best', 'avoid', 'plain'] as const).map((t) => (
                    <li key={t} className="flex items-center gap-1">
                        <span aria-hidden="true" className={`flex h-4 w-4 items-center justify-center rounded border text-[9px] font-bold ${TONE[t].className}`}>{TONE[t].mark}</span>
                        {TONE[t].label}
                    </li>
                ))}
                <li className="flex items-center gap-1">
                    <span aria-hidden="true" className="h-4 w-4 rounded border-2 border-dashed border-amber-500 bg-amber-50" />Exit row area
                </li>
            </ul>
            <div className="mx-auto max-w-md rounded-t-[6rem] rounded-b-3xl border-2 border-slate-300 px-1 pb-3 sm:px-3">
                <p className="pb-2 pt-6 text-center text-xs font-bold uppercase tracking-wide text-slate-500">Cockpit · Front</p>
                <ol className="space-y-2">
                    {aircraft.schematic.map((block, i) => block.kind === 'SEATS'
                        ? <Block key={block.id} aircraft={aircraft} block={block} highlighted={highlighted} />
                        : <li key={`service-${i}`} className="rounded bg-slate-200 py-1 text-center text-xs font-semibold text-slate-600">{block.label}</li>)}
                </ol>
            </div>
            <figcaption className="mt-3 text-xs text-slate-500">
                Representative zones of the {aircraft.name}, not a seat map. Zone tags (B = best, A = avoid) match the zone lists on this page.
            </figcaption>
        </figure>
    );
}
