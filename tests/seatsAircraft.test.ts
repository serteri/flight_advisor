import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { areaCovers, economyLayouts, seatBlock, selectSeats } from '../lib/seats/advisor';
import { AIRCRAFT, findAircraft } from '../lib/seats/aircraft';
import type { Aircraft, ZoneArea } from '../lib/seats/types';

const REQUIRED = [
    'boeing-787-9', 'boeing-787-8', 'boeing-777-300er', 'boeing-737-800', 'boeing-737-max-8',
    'airbus-a350-900', 'airbus-a350-1000', 'airbus-a330-300', 'airbus-a330-900neo', 'airbus-a321neo',
    'airbus-a320neo', 'airbus-a320-200', 'airbus-a380-800', 'airbus-a220-300', 'embraer-e190', 'boeing-767-300er',
];
const LAYOUT = /^[1-4](-[1-4]){1,2}$/;

/** Every drawn seat an area covers, as "section:row:block:index". */
function covered(aircraft: Aircraft, area: ZoneArea): string[] {
    const block = seatBlock(aircraft, area);
    if (!block) return [];
    return Array.from({ length: block.rows }, (_, row) => row).flatMap((row) =>
        selectSeats(block.layout, 'ALL')
            .filter((seat) => areaCovers(area, block, row, seat))
            .map((seat) => `${block.id}:${row}:${seat.block}:${seat.index}`));
}

describe('seat guide aircraft data', () => {
    it('has the required aircraft with unique, URL-safe slugs', () => {
        const slugs = AIRCRAFT.map((a) => a.slug);
        assert.equal(new Set(slugs).size, slugs.length);
        assert.ok(slugs.length >= 16 && slugs.length <= 20);
        for (const slug of REQUIRED) assert.ok(findAircraft(slug), slug);
        for (const slug of slugs) assert.match(slug, /^[a-z0-9-]+$/);
        assert.equal(findAircraft('concorde'), undefined);
    });

    for (const a of AIRCRAFT) {
        describe(a.slug, () => {
            it('has the required fields', () => {
                assert.ok(a.name && a.summary && a.typicalRange);
                assert.ok(a.name.startsWith(a.manufacturer));
                assert.match(a.configurationNote, /vary by airline/);
                assert.ok(a.bestZones.length >= 3 && a.bestZones.length <= 4);
                assert.ok(a.avoidZones.length >= 3 && a.avoidZones.length <= 4);
                for (const z of [...a.bestZones, ...a.avoidZones]) assert.ok(z.title && z.reason, z.id);
                for (const z of a.bestZones) assert.ok(z.tradeoff && z.priorities.length, z.id);
                const ids = [...a.bestZones, ...a.avoidZones].map((z) => z.id);
                assert.equal(new Set(ids).size, ids.length);
            });

            it('has valid cabins and layouts', () => {
                const classes = a.cabins.map((c) => c.class);
                assert.equal(new Set(classes).size, classes.length);
                assert.ok(classes.includes('ECONOMY'));
                for (const c of a.cabins) {
                    for (const layout of [c.layout, ...(c.otherLayouts ?? [])]) assert.match(layout, LAYOUT);
                    assert.ok(c.comfortNote);
                    for (const [low, high] of [c.pitchInches, c.widthInches]) assert.ok(low > 0 && low <= high);
                }
                // A single aisle means two blocks, a twin aisle three.
                for (const layout of economyLayouts(a)) {
                    assert.equal(layout.split('-').length, a.bodyType === 'WIDEBODY' ? 3 : 2, layout);
                }
            });

            it('draws every cabin and every zone on the schematic', () => {
                const blocks = a.schematic.flatMap((b) => (b.kind === 'SEATS' ? [b] : []));
                assert.equal(new Set(blocks.map((b) => b.id)).size, blocks.length);
                for (const c of a.cabins) assert.ok(blocks.some((b) => b.cabin === c.class), c.class);
                for (const b of blocks) assert.ok(b.rows > 0 && LAYOUT.test(b.layout), b.id);
                assert.ok(blocks.some((b) => b.exit));
                assert.ok(a.schematic.some((b) => b.kind === 'SERVICE'));
                for (const z of [...a.bestZones, ...a.avoidZones]) {
                    const block = seatBlock(a, z.area);
                    assert.ok(block, `${z.id}: no section ${z.area.section}`);
                    for (const row of z.area.rows) assert.ok(row >= -block.rows && row < block.rows, `${z.id} row ${row}`);
                    assert.ok(covered(a, z.area).length > 0, `${z.id} covers no seat`);
                }
            });

            it('never marks a seat as both best and avoid', () => {
                const best = new Set(a.bestZones.flatMap((z) => covered(a, z.area)));
                for (const z of a.avoidZones) {
                    assert.deepEqual(covered(a, z.area).filter((s) => best.has(s)), [], z.id);
                }
            });
        });
    }
});
