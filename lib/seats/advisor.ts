// Deterministic seat priority matcher over the real seats of one map.

import { allSeats, type Seat, type SeatMap } from './layouts';

export const PRIORITIES = ['EXTRA_LEGROOM', 'QUIET_SLEEP', 'COUPLES_TWO_SEAT', 'FAST_EXIT', 'WINDOW_VIEW'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_INFO: Record<Priority, { label: string; tradeOff: string }> = {
    EXTRA_LEGROOM: {
        label: 'Extra legroom',
        tradeOff: 'Exit and bulkhead seats give more room, but bags go overhead for take-off, armrests are often fixed, doors can be draughty and bulkheads often take bassinets.',
    },
    QUIET_SLEEP: {
        label: 'Quiet sleep',
        tradeOff: 'Window seats away from lavatories, galleys and bassinets. You will need to climb past neighbours to get up.',
    },
    COUPLES_TWO_SEAT: {
        label: 'Two seats together',
        tradeOff: 'Blocks of exactly two seats. In premium cabins a divider may separate them; at the back of the aircraft service is later and motion is stronger.',
    },
    FAST_EXIT: {
        label: 'Fast exit',
        tradeOff: 'Aisle seats in the first rows of each cabin. Front cabins usually leave first; which door is used varies by airport.',
    },
    WINDOW_VIEW: {
        label: 'Window view',
        tradeOff: 'The outermost seats on each side. Over the wing the view is partly blocked, and a few window seats on real aircraft have poorly aligned windows.',
    },
};

/** Window letters differ by airline and cabin (K, L, J or D on the right), so read them from each cabin's columns. */
export function windowIds(map: SeatMap): Set<string> {
    const edges = new Map(map.segments.flatMap((s) =>
        s.type === 'cabin' ? [[s.cabin, [s.columns[0][0], s.columns.at(-1)!.at(-1)]] as const] : []));
    return new Set(allSeats(map).filter((s) => edges.get(s.cabin)?.includes(s.letter)).map((s) => s.id));
}
const has = (s: Seat, ...flags: Seat['flags']) => flags.some((f) => s.flags.includes(f));

/** Aisle seat: it sits on the inner edge of a side block or the edge of the middle block. */
function aisleIds(map: SeatMap): Set<string> {
    const ids = new Set<string>();
    for (const { blocks: [left, middle, right] } of map.rows) {
        for (const seat of [left.at(-1), middle[0], middle.at(-1), right[0]]) {
            // A lone window seat in a 1-2-1 cabin also has direct aisle access.
            if (seat) ids.add(seat.id);
        }
    }
    return ids;
}

export function matchSeats(map: SeatMap, priority: Priority): Set<string> {
    const seats = allSeats(map);
    const windows = windowIds(map);
    const isWindow = (s: Seat) => windows.has(s.id);
    let matches: Seat[];
    if (priority === 'EXTRA_LEGROOM') {
        matches = seats.filter((s) => has(s, 'exitRow', 'bulkhead'));
    } else if (priority === 'QUIET_SLEEP') {
        // Skip each noisy row and the rows either side of it.
        const noisy = new Set<number>();
        map.rows.forEach((row, i) => {
            if (row.blocks.flat().some((s) => has(s, 'avoidSeat', 'limitedRecline', 'bassinet'))) {
                for (const near of [map.rows[i - 1], row, map.rows[i + 1]]) if (near) noisy.add(near.rowNumber);
            }
        });
        matches = seats.filter((s) => isWindow(s) && !noisy.has(s.row) && !has(s, 'exitRow'));
    } else if (priority === 'COUPLES_TWO_SEAT') {
        matches = seats.filter((s) => s.blockSize === 2 && !has(s, 'avoidSeat'));
    } else if (priority === 'FAST_EXIT') {
        const front = new Set(map.cabins.flatMap((c) => map.rows.filter((r) => r.cabin === c.code).slice(0, 3).map((r) => r.rowNumber)));
        const aisle = aisleIds(map);
        matches = seats.filter((s) => front.has(s.row) && aisle.has(s.id));
    } else {
        matches = seats.filter(isWindow);
    }
    return new Set(matches.map((s) => s.id));
}

export function filterSeatMaps(maps: SeatMap[], airline: string, aircraft: string): SeatMap[] {
    return maps.filter((m) => (!airline || m.airline === airline) && (!aircraft || m.aircraft === aircraft));
}
