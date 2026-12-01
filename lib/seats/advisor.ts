import type { Aircraft, BestZone, BodyType, Manufacturer, Priority, SchematicBlock, ZoneArea } from './types';

export const PRIORITIES: Array<{ id: Priority; label: string; tradeoff: string }> = [
    { id: 'EXTRA_LEGROOM', label: 'Extra legroom', tradeoff: 'Exit rows trade comfort for rules: eligibility checks, often no bag at your feet, and a colder spot near the door.' },
    { id: 'QUIET_SLEEP', label: 'Quiet sleep', tradeoff: 'A window gives you a wall to lean on and nobody waking you, but getting out means disturbing others.' },
    { id: 'COUPLES_TWO_SEAT', label: 'Two seats together', tradeoff: 'A pair keeps strangers out of your row, but pairs are limited and sell early.' },
    { id: 'FAST_EXIT', label: 'Fast exit', tradeoff: 'Front seats get you off sooner, but overhead bins and noise near the door can be busier.' },
    { id: 'WINDOW_VIEW', label: 'Window view', tradeoff: 'Window seats away from the wing see the most, at the cost of easy aisle access.' },
];

export type PriorityMatch = {
    priority: Priority;
    zones: BestZone[];
    /** General trade-off for the priority; each zone carries its own as well. */
    tradeoff: string;
    availability: 'ECONOMY' | 'UPGRADE_ONLY' | 'NONE';
};

type SeatBlock = Extract<SchematicBlock, { kind: 'SEATS' }>;

export function seatBlock(aircraft: Aircraft, area: ZoneArea): SeatBlock | undefined {
    return aircraft.schematic.find((b): b is SeatBlock => b.kind === 'SEATS' && b.id === area.section);
}

export function matchPriority(aircraft: Aircraft, priority: Priority): PriorityMatch {
    const zones = aircraft.bestZones.filter((z) => z.priorities.includes(priority));
    const inEconomy = zones.some((z) => seatBlock(aircraft, z.area)?.cabin === 'ECONOMY');
    return {
        priority,
        zones,
        tradeoff: PRIORITIES.find((p) => p.id === priority)!.tradeoff,
        availability: zones.length === 0 ? 'NONE' : inEconomy ? 'ECONOMY' : 'UPGRADE_ONLY',
    };
}

const TIER: Record<PriorityMatch['availability'], number> = { ECONOMY: 0, UPGRADE_ONLY: 1, NONE: 2 };

/**
 * Orders aircraft for a priority: economy matches first, then upgrade-only, then
 * none. Extra legroom is further ordered by typical economy pitch; ties keep the
 * input order.
 */
export function rankForPriority(list: Aircraft[], priority: Priority): Array<{ aircraft: Aircraft; match: PriorityMatch }> {
    const pitch = (a: Aircraft) => {
        const [low, high] = a.cabins.find((c) => c.class === 'ECONOMY')!.pitchInches;
        return low + high;
    };
    return list
        .map((aircraft) => ({ aircraft, match: matchPriority(aircraft, priority) }))
        .sort((a, b) =>
            TIER[a.match.availability] - TIER[b.match.availability]
            || (priority === 'EXTRA_LEGROOM' ? pitch(b.aircraft) - pitch(a.aircraft) : 0));
}

export type SeatPosition = { block: number; index: number };

/** Seats of one drawn row, as block/index pairs, that a selector covers. */
export function selectSeats(layout: string, selector: ZoneArea['seats']): SeatPosition[] {
    const blocks = layout.split('-').map(Number);
    return blocks.flatMap((size, block) =>
        Array.from({ length: size }, (_, index) => ({ block, index })).filter(({ index }) => {
            const first = block === 0;
            const last = block === blocks.length - 1;
            const window = (first && index === 0) || (last && index === size - 1);
            const aisle = (!first && index === 0) || (!last && index === size - 1);
            switch (selector) {
                case 'ALL': return true;
                case 'WINDOW': return window;
                case 'AISLE': return aisle;
                case 'MIDDLE': return !window && !aisle;
                case 'SIDE_PAIRS': return size === 2 && (first || last);
            }
        }));
}

export function areaCovers(area: ZoneArea, block: SeatBlock, row: number, seat: SeatPosition): boolean {
    if (area.section !== block.id) return false;
    if (!area.rows.some((r) => (r < 0 ? block.rows + r : r) === row)) return false;
    return selectSeats(block.layout, area.seats).some((s) => s.block === seat.block && s.index === seat.index);
}

export type DirectoryFilters = {
    query?: string;
    manufacturer?: Manufacturer | 'ALL';
    bodyType?: BodyType | 'ALL';
    /** Economy layout, including ones only some airlines fly. */
    layout?: string;
};

export function economyLayouts(aircraft: Aircraft): string[] {
    const economy = aircraft.cabins.find((c) => c.class === 'ECONOMY')!;
    return [economy.layout, ...(economy.otherLayouts ?? [])];
}

export function filterAircraft(list: Aircraft[], { query = '', manufacturer = 'ALL', bodyType = 'ALL', layout = 'ALL' }: DirectoryFilters): Aircraft[] {
    // "787 9", "787-9" and "a350" should all match.
    const normalise = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
    const needle = normalise(query);
    return list.filter((a) =>
        (manufacturer === 'ALL' || a.manufacturer === manufacturer)
        && (bodyType === 'ALL' || a.bodyType === bodyType)
        && (layout === 'ALL' || economyLayouts(a).includes(layout))
        && (!needle || normalise(`${a.name} ${a.slug}`).includes(needle)));
}
