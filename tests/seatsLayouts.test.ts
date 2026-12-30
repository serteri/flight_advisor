import { test } from 'node:test';
import assert from 'node:assert/strict';

import { filterSeatMaps, matchSeats, PRIORITIES } from '@/lib/seats/advisor';
import { allSeats, findSeatMap, SEAT_MAPS, type CabinCode, type SeatMap } from '@/lib/seats/layouts';

// slug: total, seats per cabin, and the exact row numbers used.
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const EXPECTED: Record<string, { total: number; cabins: Partial<Record<CabinCode, number>>; rows: number[] }> = {
    'turkish-airlines-boeing-777-300er-349': { total: 349, cabins: { BUSINESS: 49, ECONOMY: 300 }, rows: [...range(1, 7), ...range(11, 16), ...range(23, 38), ...range(40, 53)] },
    'turkish-airlines-boeing-787-9': { total: 300, cabins: { BUSINESS: 30, ECONOMY: 270 }, rows: range(1, 40) },
    'emirates-boeing-777-300er-354': { total: 354, cabins: { FIRST: 8, BUSINESS: 42, ECONOMY: 304 }, rows: [1, 2, ...range(6, 11), ...range(17, 21), ...range(23, 50)] },
    'qantas-boeing-787-9': { total: 236, cabins: { BUSINESS: 42, PREMIUM: 28, ECONOMY: 166 }, rows: [...range(1, 8), ...range(10, 12), ...range(20, 23), ...range(40, 44), ...range(46, 59)] },
    'singapore-airlines-a350-900-lh': { total: 253, cabins: { BUSINESS: 42, PREMIUM: 24, ECONOMY: 187 }, rows: [11, 12, ...range(14, 22), ...range(31, 33), ...range(41, 62)] },
    'lufthansa-a350-900-293': { total: 293, cabins: { BUSINESS: 48, PREMIUM: 21, ECONOMY: 224 }, rows: [...range(1, 8), 12, 14, 15, 16, ...range(18, 42)] },
    'qatar-airways-a350-1000': { total: 327, cabins: { BUSINESS: 46, ECONOMY: 281 }, rows: [...range(1, 12), ...range(16, 48)] },
    'british-airways-a350-1000': { total: 331, cabins: { BUSINESS: 56, PREMIUM: 56, ECONOMY: 219 }, rows: [...range(1, 11), ...range(15, 17), ...range(20, 26), ...range(30, 35), ...range(40, 59)] },
    'united-boeing-787-9': { total: 257, cabins: { BUSINESS: 48, PREMIUM: 21, ECONOMY: 188 }, rows: [...range(1, 12), ...range(20, 22), ...range(30, 35), ...range(42, 57)] },
    'air-france-a350-900-324': { total: 324, cabins: { BUSINESS: 34, PREMIUM: 24, ECONOMY: 266 }, rows: [...range(1, 12), ...range(16, 45)] },
    'delta-air-lines-a350-900-306': { total: 306, cabins: { BUSINESS: 32, PREMIUM: 48, ECONOMY: 226 }, rows: [...range(1, 9), ...range(20, 25), ...range(30, 55)] },
    'ana-boeing-787-9-246': { total: 246, cabins: { BUSINESS: 40, PREMIUM: 14, ECONOMY: 192 }, rows: [...range(1, 11), 15, 16, ...range(20, 42)] },
    'cathay-pacific-a350-900-280': { total: 280, cabins: { BUSINESS: 38, PREMIUM: 28, ECONOMY: 214 }, rows: [11, 12, ...range(14, 21), ...range(30, 33), ...range(39, 48), ...range(59, 74)] },
    'klm-boeing-787-9-275': { total: 275, cabins: { BUSINESS: 30, PREMIUM: 21, ECONOMY: 224 }, rows: [...range(1, 8), 11, 12, 14, ...range(17, 26), ...range(30, 45)] },
    'american-airlines-boeing-787-9-285': { total: 285, cabins: { BUSINESS: 30, PREMIUM: 21, ECONOMY: 234 }, rows: range(1, 39) },
    'air-canada-boeing-787-9-298': { total: 298, cabins: { BUSINESS: 30, PREMIUM: 21, ECONOMY: 247 }, rows: [...range(1, 8), ...range(12, 14), ...range(18, 46)] },
    'japan-airlines-a350-1000-239': { total: 239, cabins: { FIRST: 6, BUSINESS: 54, PREMIUM: 24, ECONOMY: 155 }, rows: [...range(1, 19), ...range(45, 62)] },
    'etihad-airways-a350-1000-371': { total: 371, cabins: { BUSINESS: 44, ECONOMY: 327 }, rows: [...range(5, 15), ...range(20, 57)] },
};
const map = (slug: string): SeatMap => findSeatMap(slug)!;

test('exactly the eighteen configurations', () => {
    assert.deepEqual(SEAT_MAPS.map((m) => m.slug), Object.keys(EXPECTED));
});

test('rendered seats equal the total and every cabin count', () => {
    for (const m of SEAT_MAPS) {
        const want = EXPECTED[m.slug];
        const seats = allSeats(m);
        assert.equal(m.totalSeats, want.total, m.slug);
        assert.equal(seats.length, m.totalSeats, m.slug);
        assert.equal(m.cabins.reduce((n, c) => n + c.seats, 0), m.totalSeats, m.slug);
        for (const c of m.cabins) {
            assert.equal(c.seats, want.cabins[c.code], `${m.slug} ${c.code}`);
            assert.equal(seats.filter((s) => s.cabin === c.code).length, c.seats, `${m.slug} ${c.code}`);
        }
        assert.equal(new Set(seats.map((s) => s.id)).size, seats.length, `${m.slug} duplicate seat`);
    }
});

test('full row lists with real jumps, each row drawn once', () => {
    for (const m of SEAT_MAPS) {
        assert.deepEqual(m.rows.map((r) => r.rowNumber), EXPECTED[m.slug].rows, m.slug);
        assert.equal(m.segments.filter((s) => s.type === 'row').length, m.rows.length, m.slug);
        for (const r of m.rows) {
            assert.deepEqual(r.letters.filter(Boolean), r.blocks.flat().map((s) => s.letter));
            assert.equal(r.blocks.length, 3, `${m.slug} ${r.rowNumber}`);
        }
        assert.ok(m.segments.filter((s) => s.type === 'door').length >= 4);
        assert.ok(m.segments.some((s) => s.type === 'service' && s.lavatories > 0));
        assert.ok(m.rows.some((r) => r.rowNumber === m.wingSpan.startRow) && m.rows.some((r) => r.rowNumber === m.wingSpan.endRow));
    }
});

test('spot checks: letters and tapered rows', () => {
    const letters = (slug: string, row: number) => map(slug).rows.find((r) => r.rowNumber === row)!.letters;
    assert.deepEqual(letters('turkish-airlines-boeing-777-300er-349', 51), ['A', 'B', null, 'D', 'E', 'G', null, 'J', 'K']);
    assert.deepEqual(letters('turkish-airlines-boeing-787-9', 8), ['A', null, 'K']);
    assert.deepEqual(letters('emirates-boeing-777-300er-354', 50), ['J', 'K']);
    assert.deepEqual(letters('qantas-boeing-787-9', 59), ['B', 'C', null, 'D', 'E', 'F', null, 'H', 'J']);
    assert.deepEqual(letters('lufthansa-a350-900-293', 16), ['A', 'B', null, 'D', 'E', 'G', null, 'J', 'K']);
});

test('every flagged seat explains itself', () => {
    for (const m of SEAT_MAPS) {
        for (const s of allSeats(m)) assert.equal(s.notes.length > 0, s.flags.length > 0, `${m.slug} ${s.id}`);
        assert.ok(allSeats(m).some((s) => s.flags.includes('exitRow')), m.slug);
    }
});

test('priority filter highlights real seats that fit', () => {
    for (const m of SEAT_MAPS) {
        const seats = new Map(allSeats(m).map((s) => [s.id, s]));
        for (const p of PRIORITIES) {
            const ids = [...matchSeats(m, p)];
            assert.ok(ids.length > 0 && ids.length < seats.size, `${m.slug} ${p}`);
            const picked = ids.map((id) => seats.get(id)!);
            assert.ok(picked.every(Boolean), `${m.slug} ${p}`);
            if (p === 'EXTRA_LEGROOM') assert.ok(picked.every((s) => s.flags.includes('exitRow') || s.flags.includes('bulkhead')));
            if (p === 'COUPLES_TWO_SEAT') assert.ok(picked.every((s) => s.blockSize === 2));
            if (p === 'WINDOW_VIEW') assert.ok(picked.every((s) => {
                const row = m.rows.find((r) => r.rowNumber === s.row)!.letters;
                return s.letter === row[0] || s.letter === row.at(-1);
            }), m.slug);
            if (p === 'QUIET_SLEEP') assert.ok(picked.every((s) => !s.flags.includes('avoidSeat') && !s.flags.includes('bassinet')));
        }
    }
});

test('no third-party source names in the seats module', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const files = ['lib/seats', 'components/seats', 'app/[locale]/(public)/seats'].flatMap((dir) =>
        readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`));
    for (const file of files) assert.doesNotMatch(readFileSync(file, 'utf8'), /aerolopa/i, file);
});

test('Batch 3 spot checks', () => {
    const letters = (slug: string, row: number) => map(slug).rows.find((r) => r.rowNumber === row)!.letters;
    assert.deepEqual(letters('delta-air-lines-a350-900-306', 40), ['B', 'C', null, 'D', 'E', 'F', null, 'G', 'H']);
    assert.deepEqual(letters('klm-boeing-787-9-275', 44), ['D', 'E', 'G', null, 'H', 'J']);
});

test('Batch 4 spot checks', () => {
    const letters = (slug: string, row: number) => map(slug).rows.find((r) => r.rowNumber === row)!.letters;
    assert.deepEqual(letters('american-airlines-boeing-787-9-285', 8), ['A', null, 'L']);
    assert.deepEqual(letters('air-canada-boeing-787-9-298', 30), ['A', 'B', 'C']);
    assert.deepEqual(letters('japan-airlines-a350-1000-239', 1), ['A', null, 'D', null, 'K']);
    assert.deepEqual(letters('japan-airlines-a350-1000-239', 62), ['A', 'C']);
    assert.deepEqual(letters('etihad-airways-a350-1000-371', 38), ['D', 'E', 'G']);
    const windows = matchSeats(map('american-airlines-boeing-787-9-285'), 'WINDOW_VIEW');
    assert.ok(windows.has('12L') && !windows.has('12K'));
});

test('directory filters by airline and aircraft', () => {
    assert.equal(filterSeatMaps(SEAT_MAPS, '', '').length, 18);
    assert.equal(filterSeatMaps(SEAT_MAPS, 'Turkish Airlines', '').length, 2);
    assert.equal(filterSeatMaps(SEAT_MAPS, '', 'Boeing 787-9').length, 7);
    assert.equal(filterSeatMaps(SEAT_MAPS, 'Emirates', 'Airbus A350-900').length, 0);
});

test('Qantas 787-9 widths match the airline page they cite', () => {
    const qantas = map('qantas-boeing-787-9');
    assert.deepEqual(qantas.cabins.map((c) => [c.code, c.width]), [['BUSINESS', '23–24 in'], ['PREMIUM', '22.8 in'], ['ECONOMY', '17.2 in']]);
    assert.deepEqual(qantas.widthSource, { url: 'https://www.qantas.com/en-au/onboard/fleet/787', verified: '2026-12-29' });
});
