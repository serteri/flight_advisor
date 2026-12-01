import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PRIORITIES, filterAircraft, matchPriority, rankForPriority, seatBlock, selectSeats } from '../lib/seats/advisor';
import { AIRCRAFT, findAircraft } from '../lib/seats/aircraft';

const plane = (slug: string) => findAircraft(slug)!;

describe('seat selectors', () => {
    const picks = (layout: string, selector: Parameters<typeof selectSeats>[1]) =>
        selectSeats(layout, selector).map((s) => `${s.block}.${s.index}`);

    it('finds windows, aisles and middles', () => {
        assert.deepEqual(picks('3-3', 'WINDOW'), ['0.0', '1.2']);
        assert.deepEqual(picks('3-3', 'AISLE'), ['0.2', '1.0']);
        assert.deepEqual(picks('3-3', 'MIDDLE'), ['0.1', '1.1']);
        assert.deepEqual(picks('2-4-2', 'MIDDLE'), ['1.1', '1.2']);
    });

    it('only treats two-seat blocks beside a window as pairs', () => {
        assert.deepEqual(picks('2-3', 'SIDE_PAIRS'), ['0.0', '0.1']);
        assert.deepEqual(picks('2-4-2', 'SIDE_PAIRS'), ['0.0', '0.1', '2.0', '2.1']);
        assert.deepEqual(picks('3-3', 'SIDE_PAIRS'), []);
        assert.deepEqual(picks('3-2-3', 'SIDE_PAIRS'), []);
    });
});

describe('priority matching', () => {
    it('matches every priority except pairs in economy on every aircraft', () => {
        for (const a of AIRCRAFT) {
            for (const { id } of PRIORITIES.filter((p) => p.id !== 'COUPLES_TWO_SEAT')) {
                const match = matchPriority(a, id);
                assert.equal(match.availability, 'ECONOMY', `${a.slug} ${id}`);
                assert.ok(match.tradeoff);
                for (const z of match.zones) assert.ok(z.priorities.includes(id));
            }
        }
    });

    it('only recommends pairs where the drawn section really has two-seat blocks', () => {
        for (const a of AIRCRAFT) {
            for (const zone of matchPriority(a, 'COUPLES_TWO_SEAT').zones) {
                assert.ok(selectSeats(seatBlock(a, zone.area)!.layout, 'SIDE_PAIRS').length > 0, `${a.slug} ${zone.id}`);
            }
        }
    });

    it('says whether a pair is available in economy', () => {
        const availability = (slug: string) => matchPriority(plane(slug), 'COUPLES_TWO_SEAT').availability;
        for (const slug of ['airbus-a330-300', 'airbus-a220-300', 'embraer-e190', 'boeing-767-300er', 'boeing-777-300er', 'airbus-a380-800']) {
            assert.equal(availability(slug), 'ECONOMY', slug);
        }
        for (const slug of ['boeing-737-800', 'airbus-a321neo', 'boeing-787-9', 'airbus-a350-900']) {
            assert.equal(availability(slug), 'UPGRADE_ONLY', slug);
        }
    });

    it('reports no match when a type has no zone for the priority', () => {
        const bare = { ...plane('boeing-737-800'), bestZones: [] };
        assert.equal(matchPriority(bare, 'WINDOW_VIEW').availability, 'NONE');
    });

    it('sends extra legroom to the exit row and states the trade-off', () => {
        const [zone] = matchPriority(plane('boeing-787-9'), 'EXTRA_LEGROOM').zones;
        assert.equal(zone.area.section, 'exit');
        assert.match(zone.tradeoff, /colder/);
    });
});

describe('ranking', () => {
    it('puts economy pairs before upgrade-only types without dropping any', () => {
        const ranked = rankForPriority(AIRCRAFT, 'COUPLES_TWO_SEAT');
        assert.equal(ranked.length, AIRCRAFT.length);
        const tiers = ranked.map((r) => r.match.availability);
        assert.ok(tiers.lastIndexOf('ECONOMY') < tiers.indexOf('UPGRADE_ONLY'));
    });

    it('orders legroom by typical economy pitch', () => {
        const totals = rankForPriority(AIRCRAFT, 'EXTRA_LEGROOM')
            .map((r) => r.aircraft.cabins.find((c) => c.class === 'ECONOMY')!.pitchInches.reduce((sum, n) => sum + n, 0));
        assert.deepEqual(totals, [...totals].sort((a, b) => b - a));
    });
});

describe('directory filters', () => {
    const slugs = (filters: Parameters<typeof filterAircraft>[1]) => filterAircraft(AIRCRAFT, filters).map((a) => a.slug);

    it('returns everything by default', () => assert.equal(slugs({}).length, AIRCRAFT.length));

    it('searches ignoring punctuation and case', () => {
        assert.deepEqual(slugs({ query: '787 9' }), ['boeing-787-9']);
        assert.deepEqual(slugs({ query: 'A350' }), ['airbus-a350-900', 'airbus-a350-1000']);
    });

    it('combines manufacturer, body type and layout', () => {
        assert.deepEqual(slugs({ manufacturer: 'Embraer' }), ['embraer-e190']);
        assert.deepEqual(slugs({ manufacturer: 'Boeing', bodyType: 'NARROWBODY' }), ['boeing-737-800', 'boeing-737-max-8']);
        assert.deepEqual(slugs({ manufacturer: 'Airbus', layout: '2-3' }), ['airbus-a220-300']);
        assert.deepEqual(slugs({ manufacturer: 'Boeing', layout: '2-2' }), []);
    });

    it('includes layouts only some airlines fly', () => {
        assert.ok(slugs({ layout: '2-4-2' }).includes('airbus-a380-800'));
        assert.ok(slugs({ layout: '3-3-3' }).includes('boeing-777-300er'));
    });
});
