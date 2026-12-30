// Airline-specific seat maps, row by row.
//
// Unofficial reference data. Row numbers, seat blocks, doors, galleys,
// lavatories, wing position and bassinet rows were compiled in December 2026;
// pitch and width are approximate typical figures. The letters of tapered
// rear two-seat blocks are inferred. Missing windows are not recorded.

export type CabinCode = 'FIRST' | 'BUSINESS' | 'PREMIUM' | 'ECONOMY';
export type SeatFlag = 'exitRow' | 'bulkhead' | 'limitedRecline' | 'missingWindow' | 'bassinet' | 'bestSeat' | 'avoidSeat';

/** Where a map's seat widths were checked, and when (YYYY-MM-DD). */
export type WidthSource = { url: string; verified: string };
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
    /** Set only when the cabin widths were checked against the airline. */
    widthSource?: WidthSource;
    segments: Segment[];
    rows: Row[];
    wingSpan: { startRow: number; endRow: number };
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
        aircraft: 'Boeing 777-300ER', variantLabel: '349-seat 2-class', totalSeats: 349, wingSpan: { startRow: 11, endRow: 31 },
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
        aircraft: 'Boeing 787-9', variantLabel: '300-seat 2-class', totalSeats: 300, wingSpan: { startRow: 9, endRow: 24 },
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
        aircraft: 'Boeing 777-300ER', variantLabel: '354-seat 3-class', totalSeats: 354, wingSpan: { startRow: 17, endRow: 31 },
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
        slug: 'qantas-boeing-787-9', widthSource: { url: 'https://www.qantas.com/en-au/onboard/fleet/787', verified: '2026-12-29' }, airline: 'Qantas', airlineCode: 'QF',
        aircraft: 'Boeing 787-9', variantLabel: '236-seat 3-class', totalSeats: 236, wingSpan: { startRow: 10, endRow: 44 },
        cabins: [
            { code: 'BUSINESS', seats: 42, layout: '1-2-1', pitch: 'lie-flat bed', width: '23–24 in' },
            { code: 'PREMIUM', seats: 28, layout: '2-3-2', pitch: 'about 38 in', width: '22.8 in' },
            { code: 'ECONOMY', seats: 166, layout: '3-3-3', pitch: 'about 32 in', width: '17.2 in' },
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
        aircraft: 'Airbus A350-900', variantLabel: '253-seat long-haul 3-class', totalSeats: 253, wingSpan: { startRow: 19, endRow: 46 },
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
        aircraft: 'Airbus A350-900', variantLabel: '293-seat 3-class', totalSeats: 293, wingSpan: { startRow: 7, endRow: 26 },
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
    build({
        slug: 'qatar-airways-a350-1000', airline: 'Qatar Airways', airlineCode: 'QR',
        aircraft: 'Airbus A350-1000', variantLabel: '327-seat 2-class (Qsuite)', totalSeats: 327, wingSpan: { startRow: 11, endRow: 29 },
        cabins: [
            { code: 'BUSINESS', seats: 46, layout: '1-2-1', pitch: 'Qsuite lie-flat bed', width: 'about 21 in' },
            { code: 'ECONOMY', seats: 281, layout: '3-3-3', pitch: 'about 31 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 2, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'AB DEFG JK' },
            { rows: [[1, 1, 'A EF K'], [2, 2, 'B DG J'], [3, 3, 'A EF K'], [4, 4, 'B DG J'], [5, 5, 'A EF K'], [6, 6, 'B DG J'], [7, 7, 'A EF K'], [8, 8, 'B DG J'], [9, 9, 'A EF K'], [10, 10, '- EF -']] },
            'door', { lav: 1, galley: true }, { rows: [[11, 11, 'A EF K'], [12, 12, 'B DG J']] },
            { cabin: 'ECONOMY', columns: 'ABC DEF HJK' }, { rows: [[16, 16, 'AB DEF JK'], [17, 29, 'ABC DEF HJK']] }, { lav: 4, galley: true }, 'door',
            { rows: [[30, 30, 'BC - HJ'], [31, 31, 'ABC - HJK'], [32, 47, 'ABC DEF HJK'], [48, 48, '- DEF -']] }, { lav: 2, galley: true }, 'door', { lav: 0, galley: true },
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 11, '*'], ['bulkhead', 16, '*'], ['bulkhead', 32, 'DEF'],
            ['exitRow', 30, '*'], ['exitRow', 31, 'AK', OPEN_AHEAD],
            ['limitedRecline', 10, '*'], ['limitedRecline', 12, '*'], ['limitedRecline', 29, '*'], ['limitedRecline', 47, SIDES], ['limitedRecline', 48, '*'],
            ['bassinet', 16, '*'], ['bassinet', 32, 'DEF'],
            ['avoidSeat', 29, '*'], ['avoidSeat', 47, SIDES],
            ['bestSeat', 31, 'AK', OPEN_AHEAD],
        ],
    }),
    build({
        slug: 'british-airways-a350-1000', airline: 'British Airways', airlineCode: 'BA',
        aircraft: 'Airbus A350-1000', variantLabel: '331-seat 3-class (Club Suite)', totalSeats: 331, wingSpan: { startRow: 17, endRow: 41 },
        cabins: [
            { code: 'BUSINESS', seats: 56, layout: '1-2-1', pitch: 'Club Suite lie-flat bed', width: 'about 20 in' },
            { code: 'PREMIUM', seats: 56, layout: '2-4-2', pitch: 'about 38 in', width: 'about 18.5 in' },
            { code: 'ECONOMY', seats: 219, layout: '3-3-3', pitch: 'about 31 in', width: 'about 17.5 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A EF K' },
            { rows: [[1, 11, 'A EF K']] }, { lav: 2, galley: true }, 'door', { rows: [[15, 17, 'A EF K']] },
            { cabin: 'PREMIUM', columns: 'AB DEFG JK' }, { rows: [[20, 26, 'AB DEFG JK']] }, 'door',
            { cabin: 'ECONOMY', columns: 'ABC DEF HJK' }, { rows: [[30, 30, 'BC - HJ'], [31, 35, 'ABC DEF HJK']] }, { lav: 4 }, 'door',
            { rows: [[40, 40, '- DEF -'], [41, 58, 'ABC DEF HJK'], [59, 59, 'BC DEF -']] }, { lav: 2, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 15, '*'], ['bulkhead', 20, '*'], ['bulkhead', 31, 'DEF'], ['bulkhead', 40, 'DEF'],
            ['exitRow', 30, '*'], ['exitRow', 31, 'AK', OPEN_AHEAD], ['exitRow', 41, SIDES],
            ['limitedRecline', 11, '*'], ['limitedRecline', 17, '*'], ['limitedRecline', 35, '*'], ['limitedRecline', 58, 'HJK'], ['limitedRecline', 59, '*'],
            ['bassinet', 1, 'K'], ['bassinet', 15, 'AK'], ['bassinet', 20, '*'], ['bassinet', 30, '*'], ['bassinet', 31, 'DEF'], ['bassinet', 40, 'DEF'],
            ['avoidSeat', 35, '*'], ['avoidSeat', 59, '*'],
            ['bestSeat', 31, 'AK', OPEN_AHEAD],
        ],
    }),
    build({
        slug: 'united-boeing-787-9', airline: 'United Airlines', airlineCode: 'UA',
        aircraft: 'Boeing 787-9', variantLabel: '257-seat 3-class (Polaris)', totalSeats: 257, wingSpan: { startRow: 10, endRow: 35 },
        cabins: [
            { code: 'BUSINESS', seats: 48, layout: '1-2-1', pitch: 'Polaris lie-flat bed', width: 'about 20 in' },
            { code: 'PREMIUM', seats: 21, layout: '2-3-2', pitch: 'about 38 in', width: 'about 18.5 in' },
            { code: 'ECONOMY', seats: 188, layout: '3-3-3', pitch: '31–32 in', width: 'about 17 in' },
        ],
        parts: [
            { lav: 2, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DF L' },
            { rows: [[1, 8, 'A DF L']] }, { lav: 1, galley: true }, 'door', { rows: [[9, 12, 'A DF L']] },
            { cabin: 'PREMIUM', columns: 'AC DEF JL' }, { rows: [[20, 22, 'AC DEF JL']] },
            { cabin: 'ECONOMY', columns: 'ABC DEF JKL' }, { rows: [[30, 35, 'ABC DEF JKL']] }, { lav: 4 }, 'door',
            { rows: [[42, 43, 'ABC - JKL'], [44, 55, 'ABC DEF JKL'], [56, 57, 'BC DEF JK']] }, 'door', { lav: 0, galley: true },
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 9, '*'], ['bulkhead', 20, '*'], ['bulkhead', 30, '*'], ['bulkhead', 44, 'DEF'],
            ['exitRow', 42, SIDES.replace('H', 'L')],
            ['limitedRecline', 8, '*'], ['limitedRecline', 35, '*'], ['limitedRecline', 57, '*'],
            ['bassinet', 1, '*'], ['bassinet', 20, '*'], ['bassinet', 30, '*'], ['bassinet', 44, 'DEF'],
            ['avoidSeat', 35, '*'], ['avoidSeat', 57, '*'],
        ],
    }),
    build({
        slug: 'air-france-a350-900-324', airline: 'Air France', airlineCode: 'AF',
        aircraft: 'Airbus A350-900', variantLabel: '324-seat 3-class', totalSeats: 324, wingSpan: { startRow: 10, endRow: 30 },
        cabins: [
            { code: 'BUSINESS', seats: 34, layout: '1-2-1', pitch: 'lie-flat bed', width: 'about 21 in' },
            { code: 'PREMIUM', seats: 24, layout: '2-4-2', pitch: 'about 38 in', width: 'about 19 in' },
            { code: 'ECONOMY', seats: 266, layout: '3-3-3', pitch: 'about 31 in', width: 'about 17.5 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'AC DEGH JL' },
            { rows: [[1, 1, 'C - J'], [2, 2, 'A EG L'], [3, 3, 'C DH J'], [4, 4, 'A EG L'], [5, 5, 'C DH J'], [6, 6, 'A EG L'], [7, 7, 'C DH J'], [8, 8, 'A EG L'], [9, 9, 'C DH J']] },
            { lav: 2, galley: true }, 'door',
            { cabin: 'PREMIUM', columns: 'AC DEGH JL' }, { rows: [[10, 12, 'AC DEGH JL']] },
            { cabin: 'ECONOMY', columns: 'ABC DEH JKL' }, { rows: [[16, 29, 'ABC DEH JKL']] }, { lav: 4 }, 'door',
            { rows: [[30, 30, 'BC DEH JK'], [31, 44, 'ABC DEH JKL'], [45, 45, 'BC DEH JK']] }, { lav: 2, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 10, '*'], ['bulkhead', 16, '*'], ['bulkhead', 30, 'DEH'],
            ['exitRow', 30, 'BCJK'], ['exitRow', 31, 'AL', 'Window seat with no seat directly ahead (the row in front has no seat here): extra legroom.'],
            ['limitedRecline', 9, '*'], ['limitedRecline', 12, '*'], ['limitedRecline', 29, '*'], ['limitedRecline', 45, '*'],
            ['bassinet', 10, '*'], ['bassinet', 16, '*'], ['bassinet', 30, 'DEH'],
            ['avoidSeat', 29, '*'], ['avoidSeat', 45, '*'],
            ['bestSeat', 31, 'AL', 'Window seat with no seat directly ahead (the row in front has no seat here): extra legroom.'],
        ],
    }),
    build({
        slug: 'delta-air-lines-a350-900-306', airline: 'Delta Air Lines', airlineCode: 'DL',
        aircraft: 'Airbus A350-900', variantLabel: '306-seat 3-class (Delta One suites)', totalSeats: 306, wingSpan: { startRow: 20, endRow: 38 },
        cabins: [
            { code: 'BUSINESS', seats: 32, layout: '1-2-1', pitch: 'Delta One lie-flat suite', width: 'about 21 in' },
            { code: 'PREMIUM', seats: 48, layout: '2-4-2', pitch: 'about 38 in', width: 'about 18.5 in' },
            { code: 'ECONOMY', seats: 226, layout: '3-3-3', pitch: 'about 31 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 2, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A BC D' },
            { rows: [[1, 1, '- BC -'], [2, 8, 'A BC D'], [9, 9, '- BC -']] },
            { lav: 2, galley: true }, 'door',
            { cabin: 'PREMIUM', columns: 'AB DEFG HJ' }, { rows: [[20, 25, 'AB DEFG HJ']] },
            { cabin: 'ECONOMY', columns: 'ABC DEF GHJ' }, { rows: [[30, 39, 'ABC DEF GHJ']] }, { lav: 4 }, 'door',
            { rows: [[40, 40, 'BC DEF GH'], [41, 54, 'ABC DEF GHJ'], [55, 55, '- DEF -']] }, { lav: 2, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 20, '*'], ['bulkhead', 30, '*'], ['bulkhead', 40, 'DEF'],
            ['exitRow', 40, 'BCGH', 'Behind the door: extra legroom, but the tray table folds out of the armrest.'],
            ['bassinet', 20, 'DEFG'], ['bassinet', 30, 'DEF'], ['bassinet', 40, 'DEF'],
            ['limitedRecline', 39, '*'], ['limitedRecline', 55, '*'],
            ['avoidSeat', 39, '*', 'Last row before the lavatories: little recline and queue traffic.'], ['avoidSeat', 55, '*', 'Last row, next to the rear galley and lavatories.'],
        ],
    }),
    build({
        slug: 'ana-boeing-787-9-246', airline: 'All Nippon Airways', airlineCode: 'NH',
        aircraft: 'Boeing 787-9', variantLabel: '246-seat 3-class (international)', totalSeats: 246, wingSpan: { startRow: 15, endRow: 27 },
        cabins: [
            { code: 'BUSINESS', seats: 40, layout: '1-2-1', pitch: 'lie-flat bed', width: 'about 20 in' },
            { code: 'PREMIUM', seats: 14, layout: '2-3-2', pitch: 'about 38 in', width: 'about 19 in' },
            { code: 'ECONOMY', seats: 192, layout: '3-3-3', pitch: 'about 34 in', width: 'about 17 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A EG K' },
            { rows: [[1, 1, 'A - K'], [2, 8, 'A EG K']] }, { lav: 2 }, 'door',
            { rows: [[9, 9, 'A - K'], [10, 11, 'A EG K']] },
            { cabin: 'PREMIUM', columns: 'AC DFG HK' }, { rows: [[15, 16, 'AC DFG HK']] },
            { cabin: 'ECONOMY', columns: 'ABC DFG HJK' }, { rows: [[20, 27, 'ABC DFG HJK']] }, { lav: 3, galley: true }, 'door',
            { rows: [[28, 28, 'ABC - HJK'], [29, 40, 'ABC DFG HJK'], [41, 42, '- DFG -']] }, { lav: 2, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 9, '*'], ['bulkhead', 15, '*'], ['bulkhead', 20, '*'], ['bulkhead', 28, '*'],
            ['exitRow', 28, '*', 'Behind the door: extra legroom and no seat directly ahead.'],
            ['bassinet', 15, 'DFG'], ['bassinet', 20, 'DFG'],
            ['limitedRecline', 27, '*'], ['limitedRecline', 42, '*'],
            ['avoidSeat', 27, '*', 'Backs onto the lavatories: little recline and queue traffic.'], ['avoidSeat', 40, 'ABCHJK', 'Next to the rear lavatories.'],
        ],
    }),
    build({
        slug: 'cathay-pacific-a350-900-280', airline: 'Cathay Pacific', airlineCode: 'CX',
        aircraft: 'Airbus A350-900', variantLabel: '280-seat 3-class', totalSeats: 280, wingSpan: { startRow: 20, endRow: 47 },
        cabins: [
            { code: 'BUSINESS', seats: 38, layout: '1-2-1', pitch: 'lie-flat bed', width: 'about 21 in' },
            { code: 'PREMIUM', seats: 28, layout: '2-4-2', pitch: 'about 40 in', width: 'about 19.5 in' },
            { code: 'ECONOMY', seats: 214, layout: '3-3-3', pitch: 'about 32 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 2, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DG K' },
            { rows: [[11, 11, '- DG -'], [12, 12, 'A DG K'], [14, 19, 'A DG K']] }, { lav: 1, galley: true }, 'door',
            { rows: [[20, 21, 'A DG K']] },
            { cabin: 'PREMIUM', columns: 'AC DEFG HK' }, { rows: [[30, 32, 'AC DEFG HK'], [33, 33, 'AC - HK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[39, 39, '- DEG -'], [40, 47, 'ABC DEG HJK'], [48, 48, '- - HJK']] }, { lav: 5 }, 'door',
            { rows: [[59, 59, 'AC DEG HK'], [60, 73, 'ABC DEG HJK'], [74, 74, '- DEG -']] }, { lav: 1, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 11, '*'], ['bulkhead', 20, '*'], ['bulkhead', 30, '*'], ['bulkhead', 39, '*'], ['bulkhead', 59, '*'],
            ['exitRow', 59, '*', 'Behind the door: extra legroom and no seat directly ahead.'],
            ['bassinet', 30, 'DEFG'], ['bassinet', 39, 'DEG'], ['bassinet', 59, 'DEG'],
            ['limitedRecline', 47, '*'], ['limitedRecline', 74, '*'],
            ['avoidSeat', 48, '*', 'Next to the mid-cabin lavatories.'], ['avoidSeat', 74, '*', 'Last row, next to the rear galley and lavatory.'],
        ],
    }),
    build({
        slug: 'klm-boeing-787-9-275', airline: 'KLM', airlineCode: 'KL',
        aircraft: 'Boeing 787-9', variantLabel: '275-seat 3-class', totalSeats: 275, wingSpan: { startRow: 11, endRow: 26 },
        cabins: [
            { code: 'BUSINESS', seats: 30, layout: '1-2-1', pitch: 'lie-flat bed', width: 'about 20 in' },
            { code: 'PREMIUM', seats: 21, layout: '2-3-2', pitch: 'about 38 in', width: 'about 18.5 in' },
            { code: 'ECONOMY', seats: 224, layout: '3-3-3', pitch: 'about 31 in', width: 'about 17 in' },
        ],
        parts: [
            { lav: 2, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DG K' },
            { rows: [[1, 7, 'A DG K'], [8, 8, '- DG -']] }, { lav: 0, galley: true }, 'door',
            { cabin: 'PREMIUM', columns: 'AC DEG HK' }, { rows: [[11, 12, 'AC DEG HK'], [14, 14, 'AC DEG HK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[17, 26, 'ABC DEG HJK']] }, { lav: 4 }, 'door',
            { rows: [[30, 43, 'ABC DEG HJK'], [44, 44, '- DEG HJ'], [45, 45, '- DEG -']] }, { lav: 1, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 11, '*'], ['bulkhead', 17, '*'], ['bulkhead', 30, '*'],
            ['exitRow', 30, '*', 'Behind the door: extra legroom and no seat directly ahead.'],
            ['bassinet', 11, 'DEG'], ['bassinet', 17, 'DEG'], ['bassinet', 30, 'DEG'],
            ['limitedRecline', 26, '*'], ['limitedRecline', 45, '*'],
            ['avoidSeat', 26, '*', 'Backs onto the lavatories: little recline and queue traffic.'], ['avoidSeat', 45, '*', 'Last row, next to the rear galley and lavatory.'],
        ],
    }),
    build({
        slug: 'american-airlines-boeing-787-9-285', airline: 'American Airlines', airlineCode: 'AA',
        aircraft: 'Boeing 787-9', variantLabel: '285-seat 3-class (Flagship Business)', totalSeats: 285, wingSpan: { startRow: 10, endRow: 26 },
        cabins: [
            { code: 'BUSINESS', seats: 30, layout: '1-2-1', pitch: 'Flagship Business lie-flat bed', width: 'about 21 in' },
            { code: 'PREMIUM', seats: 21, layout: '2-3-2', pitch: 'about 38 in', width: 'about 19 in' },
            { code: 'ECONOMY', seats: 234, layout: '3-3-3', pitch: '31–32 in (about 35 in in Main Cabin Extra)', width: 'about 17 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DH L' },
            { rows: [[1, 7, 'A DH L'], [8, 8, 'A - L']] }, { lav: 1, galley: true }, 'door',
            { cabin: 'PREMIUM', columns: 'AC DEH JL' }, { rows: [[9, 11, 'AC DEH JL']] },
            { cabin: 'ECONOMY', columns: 'ABC DEH JKL' }, { rows: [[12, 22, 'ABC DEH JKL'], [23, 23, '- DEH -']] }, { lav: 4 }, 'door',
            { rows: [[24, 37, 'ABC DEH JKL'], [38, 39, '- DEH -']] }, { lav: 1, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 9, '*'], ['bulkhead', 12, '*'], ['bulkhead', 24, 'DEH'],
            ['exitRow', 24, 'ABCJKL', 'Behind the door: extra legroom and no seat directly ahead.'], ['missingWindow', 24, 'AL'],
            ['bassinet', 9, 'DEH'], ['bassinet', 12, 'DEH'], ['bassinet', 24, 'DEH'],
            ['limitedRecline', 8, '*'], ['limitedRecline', 23, '*'], ['limitedRecline', 39, '*'],
            ['avoidSeat', 22, 'ABCJKL'], ['avoidSeat', 23, '*'], ['avoidSeat', 39, '*', 'Last row, next to the rear galley and lavatory.'],
        ],
    }),
    build({
        slug: 'air-canada-boeing-787-9-298', airline: 'Air Canada', airlineCode: 'AC',
        aircraft: 'Boeing 787-9', variantLabel: '298-seat 3-class (Signature Class)', totalSeats: 298, wingSpan: { startRow: 14, endRow: 30 },
        cabins: [
            { code: 'BUSINESS', seats: 30, layout: '1-2-1', pitch: 'Signature Class lie-flat bed', width: 'about 21 in' },
            { code: 'PREMIUM', seats: 21, layout: '2-3-2', pitch: 'about 38 in', width: 'about 19.5 in' },
            { code: 'ECONOMY', seats: 247, layout: '3-3-3', pitch: 'about 31 in', width: 'about 17 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DG K' },
            { rows: [[1, 1, 'A - K'], [2, 8, 'A DG K']] }, { lav: 2, galley: true }, 'door',
            { cabin: 'PREMIUM', columns: 'AC DEG HK' }, { rows: [[12, 14, 'AC DEG HK']] },
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[18, 29, 'ABC DEG HJK'], [30, 30, 'ABC - -']] }, { lav: 2 }, 'door',
            { rows: [[31, 44, 'ABC DEG HJK'], [45, 45, 'BC DEG HJ'], [46, 46, '- DEG -']] }, { lav: 2, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 12, '*'], ['bulkhead', 18, '*'], ['bulkhead', 31, 'DEG'],
            ['exitRow', 31, SIDES, 'At the door: extra legroom, though the door can intrude on the window seats.'],
            ['bassinet', 2, 'DG'], ['bassinet', 12, 'DEG'], ['bassinet', 18, 'DEG'], ['bassinet', 31, 'DEG'],
            ['limitedRecline', 30, '*'], ['limitedRecline', 46, '*'],
            ['avoidSeat', 30, '*'], ['avoidSeat', 45, 'BCHJ'], ['avoidSeat', 46, '*'],
        ],
    }),
    build({
        slug: 'japan-airlines-a350-1000-239', airline: 'Japan Airlines', airlineCode: 'JL',
        aircraft: 'Airbus A350-1000', variantLabel: '239-seat 4-class', totalSeats: 239, wingSpan: { startRow: 15, endRow: 50 },
        cabins: [
            { code: 'FIRST', seats: 6, layout: '1-1-1', pitch: 'private suite', width: 'suite' },
            { code: 'BUSINESS', seats: 54, layout: '1-2-1', pitch: 'lie-flat suite', width: 'about 22 in' },
            { code: 'PREMIUM', seats: 24, layout: '2-4-2', pitch: 'about 42 in', width: 'about 19 in' },
            { code: 'ECONOMY', seats: 155, layout: '3-3-3', pitch: 'about 33 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 1, galley: true }, 'door', { cabin: 'FIRST', columns: 'A DG K' }, { rows: [[1, 1, 'A D K'], [2, 2, 'A G K']] },
            { cabin: 'BUSINESS', columns: 'A DG K' }, { rows: [[3, 7, 'A DG K']] }, { lav: 2, galley: true }, 'door',
            { rows: [[8, 15, 'A DG K'], [16, 16, '- DG -']] },
            { cabin: 'PREMIUM', columns: 'AC DEFG HK' }, { rows: [[17, 19, 'AC DEFG HK']] }, { lav: 2, galley: true }, 'door',
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[45, 61, 'ABC DEG HJK'], [62, 62, 'AC - -']] }, { lav: 2, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 1, '*'], ['bulkhead', 3, '*'], ['bulkhead', 17, '*'], ['bulkhead', 45, '*'],
            ['exitRow', 45, SIDES, 'Behind the door: extra legroom and no seat directly ahead.'],
            ['missingWindow', 12, 'K'], ['missingWindow', 13, 'K'], ['missingWindow', 14, 'K'], ['missingWindow', 15, 'K'],
            ['bassinet', 17, 'EF'], ['bassinet', 45, 'DG'],
            ['limitedRecline', 19, '*'], ['limitedRecline', 62, '*'],
            ['avoidSeat', 19, 'DEFG'], ['avoidSeat', 61, '*'], ['avoidSeat', 62, '*'],
        ],
    }),
    build({
        slug: 'etihad-airways-a350-1000-371', airline: 'Etihad Airways', airlineCode: 'EY',
        aircraft: 'Airbus A350-1000', variantLabel: '371-seat 2-class (Business Studios)', totalSeats: 371, wingSpan: { startRow: 24, endRow: 44 },
        cabins: [
            { code: 'BUSINESS', seats: 44, layout: '1-2-1', pitch: 'Business Studio lie-flat bed', width: 'about 20 in' },
            { code: 'ECONOMY', seats: 327, layout: '3-3-3', pitch: 'about 31 in', width: 'about 18 in' },
        ],
        parts: [
            { lav: 2, galley: true }, 'door', { cabin: 'BUSINESS', columns: 'A DG K' },
            { rows: [[5, 15, 'A DG K']] }, { lav: 3, galley: true }, 'door',
            { cabin: 'ECONOMY', columns: 'ABC DEG HJK' }, { rows: [[20, 36, 'ABC DEG HJK'], [37, 37, 'ABC - HJK']] }, { lav: 2 },
            { rows: [[38, 38, '- DEG -']] }, 'door',
            { rows: [[39, 56, 'ABC DEG HJK'], [57, 57, '- DEG -']] }, { lav: 2, galley: true }, 'door',
        ],
        marks: [
            ['bulkhead', 5, '*'], ['bulkhead', 20, '*'], ['bulkhead', 38, 'DEG'], ['bulkhead', 39, SIDES],
            ['exitRow', 39, SIDES, 'Behind the door: extra legroom and no seat directly ahead.'],
            ['bassinet', 20, 'DEG'], ['bassinet', 38, 'DEG'],
            ['limitedRecline', 15, '*'], ['limitedRecline', 38, '*'], ['limitedRecline', 57, '*'],
            ['avoidSeat', 37, '*'], ['avoidSeat', 57, '*', 'Last row, next to the rear galley and lavatories.'],
        ],
    }),
];

export function findSeatMap(slug: string): SeatMap | undefined {
    return SEAT_MAPS.find((map) => map.slug === slug);
}

export const allSeats = (map: SeatMap): Seat[] => map.rows.flatMap((row) => row.blocks.flat());
