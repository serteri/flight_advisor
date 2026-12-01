// Airline-specific seat maps, row by row.
//
// Row numbers, seat blocks, doors, galleys, lavatories, wing position and
// bassinet rows were read from the AeroLOPA map of each configuration on
// 2026-12-02. Not official airline data, and airlines swap aircraft.
// Two things the source does not label: the letters of the two-seat blocks at
// the back of both 777s (AB / JK used here), and seat pitch / width, which are
// approximate typical figures. Missing windows are not recorded, so no seat is
// flagged for one.

export type CabinCode = 'FIRST' | 'BUSINESS' | 'PREMIUM' | 'ECONOMY';
export type SeatFlag = 'exitRow' | 'bulkhead' | 'limitedRecline' | 'missingWindow' | 'bassinet' | 'bestSeat' | 'avoidSeat';

export type Cabin = { code: CabinCode; seats: number; layout: string; pitch: string; width: string };
export type Seat = { id: string; letter: string; row: number; cabin: CabinCode; blockSize: number; flags: SeatFlag[]; notes: string[] };
export type Row = {
    rowNumber: number;
    cabin: CabinCode;
    /** Seat letters left to right; null is an aisle. */
    letters: Array<string | null>;
    /** The three seat blocks (left, middle, right); a block may be empty. */
    blocks: Seat[][];
};
export type Segment =
    | { type: 'cabin'; cabin: CabinCode; columns: string[][] }
    | { type: 'row'; row: Row }
    | { type: 'door' }
    | { type: 'service'; lavatories: number; galley: boolean };

export type SeatMap = {
    slug: string;
    airline: string;
    airlineCode: string;
    aircraft: string;
    variantLabel: string;
    totalSeats: number;
    cabins: Cabin[];
    segments: Segment[];
    rows: Row[];
    wingSpan: { startRow: number; endRow: number };
    sourceUrl: string;
};

const NOTES: Record<SeatFlag, string> = {
    exitRow: 'At a door: extra legroom. Exit seats usually have no under-seat storage for take-off and landing, fixed armrests, a colder draught and eligibility rules.',
    bulkhead: 'First row behind a wall: no seat reclines into you, but bags go overhead for take-off and the tray is usually in the armrest.',
    limitedRecline: 'Backs onto a wall, galley or lavatory: recline may be limited.',
    missingWindow: 'No window at this seat.',
    bassinet: 'Bassinet position: you may sit next to an infant.',
    bestSeat: 'A good pick on this aircraft.',
    avoidSeat: 'Next to a lavatory: expect queues, light and noise.',
};

/** "A EF K" is three blocks; "-" is a block with no seats. Skipped row numbers are simply not listed. */
type RowSpec = [from: number, to: number, blocks: string];
/** Which seats carry a flag: row number, then letters ("*" for the whole row). */
type Mark = [flag: SeatFlag, row: number, letters: string, note?: string];

type Part =
    | { cabin: CabinCode; columns: string }
    | { rows: RowSpec[] }
    | 'door'
    | { lav: number; galley?: boolean };

type Spec = Omit<SeatMap, 'segments' | 'rows' | 'totalSeats'> & { totalSeats: number; parts: Part[]; marks: Mark[] };

const blockLetters = (text: string) => text.split(' ').map((block) => (block === '-' ? [] : [...block]));

function build({ parts, marks, ...spec }: Spec): SeatMap {
    const segments: Segment[] = [];
    const rows: Row[] = [];
    let cabin: CabinCode = spec.cabins[0].code;

    for (const part of parts) {
        if (part === 'door') {
            segments.push({ type: 'door' });
        } else if ('lav' in part) {
            segments.push({ type: 'service', lavatories: part.lav, galley: part.galley ?? false });
        } else if ('cabin' in part) {
            cabin = part.cabin;
            segments.push({ type: 'cabin', cabin, columns: blockLetters(part.columns) });
        } else {
            for (const [from, to, text] of part.rows) {
                for (let rowNumber = from; rowNumber <= to; rowNumber++) {
                    const groups = blockLetters(text);
                    const blocks = groups.map((group) =>
                        group.map((letter): Seat => ({ id: `${rowNumber}${letter}`, letter, row: rowNumber, cabin, blockSize: group.length, flags: [], notes: [] })));
                    const letters = groups.filter((g) => g.length).flatMap((g, i) => (i ? [null, ...g] : g));
                    const row = { rowNumber, cabin, letters, blocks };
                    rows.push(row);
                    segments.push({ type: 'row', row });
                }
            }
        }
    }

    for (const [flag, rowNumber, letters, note] of marks) {
        const seats = rows.find((r) => r.rowNumber === rowNumber)?.blocks.flat()
            .filter((s) => letters === '*' || letters.includes(s.letter)) ?? [];
        if (!seats.length) throw new Error(`${spec.slug}: ${flag} marks no seat (${rowNumber} ${letters})`);
        for (const seat of seats) {
            if (!seat.flags.includes(flag)) seat.flags.push(flag);
            seat.notes.push(note ?? NOTES[flag]);
        }
    }
    return { ...spec, segments, rows };
}

const SIDES = 'ABCHJK';
const REAR_PAIR = 'Two-seat block by the window where the fuselage narrows: no third neighbour.';
const OPEN_AHEAD = 'Window seat with no seat directly ahead (the row in front has no seat here): extra legroom.';
const AIRBUS_PAIR_ECONOMY = 'ABC DEG HJK';

export const SEAT_MAPS: SeatMap[] = [
    build({
        slug: 'turkish-airlines-boeing-777-300er-349', airline: 'Turkish Airlines', airlineCode: 'TK',
        aircraft: 'Boeing 777-300ER', variantLabel: '349-seat 2-class', totalSeats: 349,
        sourceUrl: 'https://www.aerolopa.com/tk-77w-1', wingSpan: { startRow: 11, endRow: 31 },
        cabins: [
            { code: 'BUSINESS', seats: 49, layout: '2-3-2', pitch: 'about 60 in, angled-flat', width: 'about 21 in' },
            { code: 'ECONOMY', seats: 300, layout: '3-3-3', pitch: '31–32 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'AB DEG JK' },
            { rows: [[1, 4, 'AB DEG JK']] }, 'door', { lav: 2, galley: true }, { rows: [[5, 7, 'AB DEG JK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[11, 16, 'ABC DEG HJK']] }, { lav: 2, galley: true }, 'door',
            { rows: [[23, 23, '- DEG -'], [24, 37, 'ABC DEG HJK'], [38, 38, '- DEG -']] }, { lav: 0, galley: true }, 'door',
            { rows: [[40, 41, 'ABC - HJK'], [42, 50, 'ABC DEG HJK'], [51, 53, 'AB DEG JK']] }, 'door', { lav: 2, galley: true },
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 5, '*'], ['bulkhead', 11, '*'], ['bulkhead', 23, 'DEG'], ['bulkhead', 42, 'DEG'],
            ['exitRow', 24, SIDES], ['exitRow', 40, SIDES],
            ['limitedRecline', 4, '*'], ['limitedRecline', 7, '*'], ['limitedRecline', 16, '*'], ['limitedRecline', 37, SIDES], ['limitedRecline', 38, 'DEG'], ['limitedRecline', 53, '*'],
            ['bassinet', 5, '*'], ['bassinet', 11, '*'], ['bassinet', 23, 'DEG'], ['bassinet', 42, 'DEG'],
            ['avoidSeat', 16, SIDES],
            ['bestSeat', 51, 'ABJK', REAR_PAIR], ['bestSeat', 52, 'ABJK', REAR_PAIR],
        ],
    }),
    build({
        slug: 'turkish-airlines-boeing-787-9', airline: 'Turkish Airlines', airlineCode: 'TK',
        aircraft: 'Boeing 787-9', variantLabel: '300-seat 2-class', totalSeats: 300,
        sourceUrl: 'https://www.aerolopa.com/tk-789', wingSpan: { startRow: 9, endRow: 24 },
        cabins: [
            { code: 'BUSINESS', seats: 30, layout: '1-2-1', pitch: 'lie-flat bed', width: 'about 21 in' },
            { code: 'ECONOMY', seats: 270, layout: '3-3-3', pitch: '31–32 in', width: 'about 17 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DEFG K' },
            {
                rows: [[1, 1, 'A EF K'], [2, 2, 'A DG K'], [3, 3, 'A EF K'], [4, 4, 'A DG K'], [5, 5, 'A EF K'], [6, 6, 'A DG K'], [7, 7, 'A EF K'], [8, 8, 'A - K']],
            },
            'door', { lav: 2, galley: true },
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[9, 24, 'ABC DEG HJK']] }, { lav: 3, galley: true }, 'door',
            { rows: [[25, 26, 'ABC - HJK'], [27, 38, 'ABC DEG HJK'], [39, 40, '- DEG -']] }, { lav: 2, galley: true }, 'door', { lav: 0, galley: true },
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 9, '*'], ['bulkhead', 27, 'DEG'],
            ['exitRow', 25, SIDES],
            ['limitedRecline', 8, '*'], ['limitedRecline', 24, '*'], ['limitedRecline', 38, SIDES], ['limitedRecline', 40, 'DEG'],
            ['bassinet', 9, '*'], ['bassinet', 27, 'DEG'],
            ['avoidSeat', 24, 'ABCDEG'], ['avoidSeat', 38, SIDES],
        ],
    }),
    build({
        slug: 'emirates-boeing-777-300er-354', airline: 'Emirates', airlineCode: 'EK',
        aircraft: 'Boeing 777-300ER', variantLabel: '354-seat 3-class', totalSeats: 354,
        sourceUrl: 'https://www.aerolopa.com/ek-77wq', wingSpan: { startRow: 17, endRow: 31 },
        cabins: [
            { code: 'FIRST', seats: 8, layout: '1-2-1', pitch: 'private suite', width: 'suite' },
            { code: 'BUSINESS', seats: 42, layout: '2-3-2', pitch: 'about 60 in', width: 'about 20 in' },
            { code: 'ECONOMY', seats: 304, layout: '3-4-3', pitch: '32–34 in', width: 'about 17 in' },
        ],
        parts: [
            { lav: 2, galley: true }, 'door', { cabin: 'FIRST', columns: 'A EF K' }, { rows: [[1, 2, 'A EF K']] },
            { cabin: 'BUSINESS', columns: 'AB DEF JK' }, { rows: [[6, 7, 'AB DEF JK']] }, 'door', { lav: 2, galley: true }, { rows: [[8, 11, 'AB DEF JK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEFG HJK' }, { rows: [[17, 21, 'ABC DEFG HJK']] }, { lav: 4 }, 'door',
            { rows: [[23, 23, '- DEFG -'], [24, 36, 'ABC DEFG HJK']] }, { lav: 2, galley: true }, 'door',
            { rows: [[37, 37, 'ABC - HJK'], [38, 45, 'ABC DEFG HJK'], [46, 49, 'AB DEFG JK'], [50, 50, '- - JK']] }, { lav: 1, galley: true }, 'door', { lav: 0, galley: true },
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 6, '*'], ['bulkhead', 8, '*'], ['bulkhead', 17, '*'], ['bulkhead', 23, 'DEFG'], ['bulkhead', 38, 'DEFG'],
            ['exitRow', 24, SIDES], ['exitRow', 37, SIDES],
            ['limitedRecline', 2, '*'], ['limitedRecline', 7, '*'], ['limitedRecline', 11, '*'], ['limitedRecline', 21, '*'], ['limitedRecline', 36, '*'],
            ['limitedRecline', 49, '*'], ['limitedRecline', 50, 'JK'],
            ['bassinet', 8, '*'], ['bassinet', 17, '*'], ['bassinet', 23, 'DEFG'], ['bassinet', 38, 'DEFG'],
            ['avoidSeat', 21, '*'], ['avoidSeat', 36, '*'],
            ['bestSeat', 46, 'ABJK', REAR_PAIR], ['bestSeat', 47, 'ABJK', REAR_PAIR], ['bestSeat', 48, 'ABJK', REAR_PAIR],
        ],
    }),
    build({
        slug: 'qantas-boeing-787-9', airline: 'Qantas', airlineCode: 'QF',
        aircraft: 'Boeing 787-9', variantLabel: '236-seat 3-class', totalSeats: 236,
        sourceUrl: 'https://www.aerolopa.com/qf-789', wingSpan: { startRow: 10, endRow: 44 },
        cabins: [
            { code: 'BUSINESS', seats: 42, layout: '1-2-1', pitch: 'lie-flat bed', width: 'about 22 in' },
            { code: 'PREMIUM', seats: 28, layout: '2-3-2', pitch: 'about 38 in', width: 'about 19–20 in' },
            { code: 'ECONOMY', seats: 166, layout: '3-3-3', pitch: 'about 32 in', width: 'about 17 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A EF K' },
            { rows: [[1, 1, 'A - K'], [2, 8, 'A EF K']] }, 'door', { lav: 2, galley: true }, { rows: [[10, 12, 'A EF K']] },
            { cabin: 'PREMIUM', columns: 'AB DEF JK' }, { rows: [[20, 23, 'AB DEF JK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEF HJK' }, { rows: [[40, 43, 'ABC DEF HJK'], [44, 44, 'ABC - HJK']] }, { lav: 2 }, 'door',
            { rows: [[46, 58, 'ABC DEF HJK'], [59, 59, 'BC DEF HJ']] }, { lav: 2, galley: true }, 'door', { lav: 0, galley: true },
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 10, '*'], ['bulkhead', 20, '*'], ['bulkhead', 40, '*'], ['bulkhead', 46, 'DEF'],
            ['exitRow', 46, SIDES],
            ['limitedRecline', 8, '*'], ['limitedRecline', 43, 'DEF'], ['limitedRecline', 44, SIDES], ['limitedRecline', 59, '*'],
            ['bassinet', 2, 'EF'], ['bassinet', 10, 'EF'], ['bassinet', 20, 'ABJK'], ['bassinet', 40, '*'], ['bassinet', 46, 'DEF'],
            ['avoidSeat', 43, 'DEF'], ['avoidSeat', 44, 'CH'], ['avoidSeat', 59, 'BCHJ'],
        ],
    }),
    build({
        slug: 'singapore-airlines-a350-900-lh', airline: 'Singapore Airlines', airlineCode: 'SQ',
        aircraft: 'Airbus A350-900', variantLabel: '253-seat long-haul 3-class', totalSeats: 253,
        sourceUrl: 'https://www.aerolopa.com/sq-359-lh', wingSpan: { startRow: 19, endRow: 46 },
        cabins: [
            { code: 'BUSINESS', seats: 42, layout: '1-2-1', pitch: 'lie-flat bed', width: 'about 28 in' },
            { code: 'PREMIUM', seats: 24, layout: '2-4-2', pitch: 'about 38 in', width: 'about 19 in' },
            { code: 'ECONOMY', seats: 187, layout: '3-3-3', pitch: 'about 32 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DF K' },
            { rows: [[11, 12, 'A DF K'], [14, 17, 'A DF K'], [18, 18, '- DF -']] }, { lav: 2, galley: true }, 'door', { rows: [[19, 22, 'A DF K']] },
            { cabin: 'PREMIUM', columns: 'AC DEFG HK' }, { rows: [[31, 33, 'AC DEFG HK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[41, 45, AIRBUS_PAIR_ECONOMY], [46, 46, 'ABC - HJK']] }, { lav: 4 }, 'door',
            { rows: [[47, 47, 'BC DEG HJ'], [48, 61, AIRBUS_PAIR_ECONOMY], [62, 62, '- DEG -']] }, { lav: 1, galley: true }, 'door', { lav: 0, galley: true },
        ],
        marks: [
            ['bulkhead', 11, '*'], ['bulkhead', 19, '*'], ['bulkhead', 31, '*'], ['bulkhead', 41, '*'], ['bulkhead', 47, 'DEG'],
            ['exitRow', 47, 'BCHJ'], ['exitRow', 48, 'AK', OPEN_AHEAD],
            ['limitedRecline', 18, '*'], ['limitedRecline', 22, '*'], ['limitedRecline', 45, 'DEG'], ['limitedRecline', 46, SIDES], ['limitedRecline', 61, SIDES], ['limitedRecline', 62, 'DEG'],
            ['bassinet', 19, '*'], ['bassinet', 31, 'DEFG'], ['bassinet', 41, '*'], ['bassinet', 47, 'DEG'],
            ['avoidSeat', 45, 'DEG'], ['avoidSeat', 46, SIDES], ['avoidSeat', 61, 'ABC'],
            ['bestSeat', 48, 'AK', OPEN_AHEAD],
        ],
    }),
    build({
        slug: 'lufthansa-a350-900-293', airline: 'Lufthansa', airlineCode: 'LH',
        aircraft: 'Airbus A350-900', variantLabel: '293-seat 3-class', totalSeats: 293,
        sourceUrl: 'https://www.aerolopa.com/lh-359', wingSpan: { startRow: 7, endRow: 26 },
        cabins: [
            { code: 'BUSINESS', seats: 48, layout: '2-2-2', pitch: 'lie-flat bed', width: 'about 20 in' },
            { code: 'PREMIUM', seats: 21, layout: '2-3-2', pitch: 'about 38 in', width: 'about 18–19 in' },
            { code: 'ECONOMY', seats: 224, layout: '3-3-3', pitch: '31–32 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'AC DG HK' },
            { rows: [[1, 6, 'AC DG HK']] }, 'door', { lav: 2, galley: true }, { rows: [[7, 8, 'AC DG HK']] },
            { cabin: 'PREMIUM', columns: 'AC DEG HK' }, { rows: [[12, 12, 'AC DEG HK'], [14, 15, 'AC DEG HK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[16, 16, 'AB DEG JK'], [18, 26, AIRBUS_PAIR_ECONOMY]] }, { lav: 4 }, 'door',
            { rows: [[27, 27, 'BC DEG HJ'], [28, 41, AIRBUS_PAIR_ECONOMY], [42, 42, '- DEG -']] }, { lav: 2, galley: true }, 'door', { lav: 0, galley: true },
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 7, '*'], ['bulkhead', 12, '*'], ['bulkhead', 27, 'DEG'],
            ['exitRow', 27, 'BCHJ'], ['exitRow', 28, 'AK', OPEN_AHEAD],
            ['limitedRecline', 6, '*'], ['limitedRecline', 8, '*'], ['limitedRecline', 26, '*'], ['limitedRecline', 41, SIDES], ['limitedRecline', 42, 'DEG'],
            ['bassinet', 1, 'ACHK'], ['bassinet', 27, 'DEG'],
            ['avoidSeat', 26, '*'], ['avoidSeat', 41, SIDES],
            ['bestSeat', 28, 'AK', OPEN_AHEAD],
        ],
    }),
];

export function findSeatMap(slug: string): SeatMap | undefined {
    return SEAT_MAPS.find((map) => map.slug === slug);
}

export const allSeats = (map: SeatMap): Seat[] => map.rows.flatMap((row) => row.blocks.flat());
