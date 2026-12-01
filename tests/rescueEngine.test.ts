import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    buildPlaybook, sanitizeAirport, DISRUPTION_TYPES, JURISDICTIONS, TICKET_TYPES, type RescueInput,
} from '@/lib/rescue/engine';
import { DEFAULT_FORM, parseChecked, parseForm } from '@/lib/rescue/storage';

const base: RescueInput = {
    disruptionType: 'CANCELLED', jurisdiction: 'EU_UK', ticketType: 'SINGLE_TICKET',
    originAirport: 'LHR', destinationAirport: 'IST', today: '2026-12-31',
};
const run = (over: Partial<RescueInput> = {}) => buildPlaybook({ ...base, ...over });
const care = (over: Partial<RescueInput>, label: string) => run(over).rights.items.find((i) => i.label === label)!;

const all = DISRUPTION_TYPES.flatMap((disruptionType) =>
    JURISDICTIONS.flatMap((jurisdiction) =>
        TICKET_TYPES.map((ticketType) => ({ disruptionType, jurisdiction, ticketType }))));

test('every combination yields a complete playbook', () => {
    for (const input of all) {
        const p = run(input);
        const name = Object.values(input).join(' ');
        assert.ok(p.rights.summary && p.rights.scope && p.rights.items.length >= 3, name);
        assert.ok(p.traps.length >= 3, name);
        assert.match(p.script, /BOOKING REFERENCE/, name);
        assert.match(p.script, /in writing/, name);
        assert.ok(p.checklist.length >= 5 && p.checklist.length <= 7, name);
        assert.equal(new Set(p.checklist.map((c) => c.id)).size, p.checklist.length, name);
        assert.deepEqual(p.links.map((l) => l.id), ['flights-today', 'flights-tomorrow', 'hotels', 'airport-info'], name);
    }
});

test('US and OTHER never promise European care rights', () => {
    for (const input of all.filter((i) => i.jurisdiction === 'US' || i.jurisdiction === 'OTHER')) {
        const p = run(input);
        for (const label of ['Meals and refreshments', 'Hotel and airport transfer', 'Communication and updates']) {
            assert.equal(p.rights.items.find((i) => i.label === label)?.status, 'NOT_GUARANTEED');
        }
        assert.doesNotMatch(JSON.stringify([p.rights, p.script, p.ctas]), /EU261|UK261|SHY/);
        assert.match(p.rights.summary, /no guaranteed right/);
    }
});

test('US refund and bumping rights are limited to their cases', () => {
    assert.equal(care({ jurisdiction: 'US' }, 'Refund if you decide not to travel').status, 'REQUIRED');
    assert.equal(care({ jurisdiction: 'US', disruptionType: 'DELAY_2H' }, 'Refund if you decide not to travel').status, 'CONDITIONAL');
    assert.equal(care({ jurisdiction: 'US', disruptionType: 'DENIED_BOARDING' }, 'Compensation for being bumped').status, 'CONDITIONAL');
});

test('EU/UK and Turkey: care is firm only where the facts allow it', () => {
    for (const jurisdiction of ['EU_UK', 'TURKEY'] as const) {
        assert.equal(care({ jurisdiction }, 'Meals and refreshments').status, 'REQUIRED');
        assert.equal(care({ jurisdiction }, 'Hotel and airport transfer').status, 'CONDITIONAL');
        assert.equal(care({ jurisdiction, disruptionType: 'OVERNIGHT_DELAY' }, 'Hotel and airport transfer').status, 'REQUIRED');
        for (const disruptionType of ['DELAY_2H', 'DELAY_3H_PLUS', 'MISSED_CONNECTION'] as const) {
            assert.equal(care({ jurisdiction, disruptionType }, 'Meals and refreshments').status, 'CONDITIONAL');
        }
        assert.match(care({ jurisdiction, disruptionType: 'DELAY_2H' }, 'Meals and refreshments').detail, /1,500 km/);
    }
    assert.match(run().script, /EU261 \/ UK261/);
    assert.match(run({ jurisdiction: 'TURKEY' }).script, /SHY-Passenger/);
});

test('self-transfer: warned, no protected rebooking, nothing owed for the missed flight', () => {
    for (const input of all.filter((i) => i.ticketType === 'SELF_TRANSFER')) {
        const p = run(input);
        assert.match(p.traps[0], /Self-transfer/);
        assert.match(p.rights.summary, /separate tickets/);
        assert.match(p.script, /separate tickets/);
        assert.doesNotMatch(p.script, /partner or other airlines/);
        assert.ok(p.checklist.some((c) => c.id === 'separate-tickets'));
    }
    const missed = run({ disruptionType: 'MISSED_CONNECTION', ticketType: 'SELF_TRANSFER' });
    assert.ok(missed.rights.items.every((i) => i.status !== 'REQUIRED'));
    assert.ok(!run().traps.some((t) => t.includes('Self-transfer')));
    assert.match(run().script, /partner or other airlines/);
});

test('denied boarding warns about volunteering', () => {
    const p = run({ disruptionType: 'DENIED_BOARDING' });
    assert.ok(p.traps.some((t) => t.includes('volunteer')));
    assert.match(p.script, /not volunteering/);
});

test('links: fixed Google hosts, encoded queries, today and tomorrow across a year end', () => {
    const [today, tomorrow, hotels, info] = run().links.map((l) => new URL(l.href));
    for (const url of [today, tomorrow, hotels, info]) assert.equal(url.origin, 'https://www.google.com');
    assert.equal(today.pathname, '/travel/flights');
    assert.equal(today.searchParams.get('q'), 'Flights from LHR to IST on 2026-12-31');
    assert.equal(tomorrow.searchParams.get('q'), 'Flights from LHR to IST on 2027-01-01');
    assert.equal(hotels.searchParams.get('q'), 'hotels near LHR airport tonight');
    assert.equal(info.searchParams.get('q'), 'LHR airport lounge terminal information');
});

test('links and script: codes are sanitised, bad or missing input falls back', () => {
    assert.equal(sanitizeAirport(' lhr '), 'LHR');
    for (const bad of ['', 'LH', 'LHRX', 'L1R', 'A&B', '<b>', 'https://evil.example', undefined, null, 5]) {
        assert.equal(sanitizeAirport(bad), null, String(bad));
    }
    const p = run({ originAirport: '"><script>', destinationAirport: 'IST&x=https://evil.example', today: '2026-02-31' });
    assert.doesNotMatch(JSON.stringify(p), /script>|evil/);
    assert.deepEqual([...new URL(p.links[0].href).searchParams.keys()], ['q']);
    assert.equal(new URL(p.links[0].href).searchParams.get('q'), 'Flights today');
    assert.equal(new URL(p.links[2].href).searchParams.get('q'), 'airport hotels near me tonight');
    const same = run({ originAirport: 'LHR', destinationAirport: 'LHR' });
    assert.doesNotMatch(same.links[0].label, /→/);
});

test('calls to action depend on jurisdiction and disruption', () => {
    const hrefs = (over: Partial<RescueInput>) => run(over).ctas.map((c) => c.href);
    assert.deepEqual(hrefs({}), ['/dashboard/guardian']);
    assert.deepEqual(hrefs({ jurisdiction: 'TURKEY' }), ['/dashboard/guardian']);
    assert.match(run({ jurisdiction: 'TURKEY' }).ctas[0].note, /not SHY-Passenger/);
    assert.deepEqual(hrefs({ jurisdiction: 'US' }), []);
    assert.deepEqual(hrefs({ jurisdiction: 'OTHER', disruptionType: 'MISSED_CONNECTION' }), ['/connections']);
    assert.deepEqual(hrefs({ disruptionType: 'MISSED_CONNECTION' }), ['/connections', '/dashboard/guardian']);
});

test('invalid selections are rejected', () => {
    assert.throws(() => run({ jurisdiction: 'MARS' as RescueInput['jurisdiction'] }), RangeError);
});

test('stored state: corrupt or hostile values fall back safely', () => {
    for (const raw of [null, '', 'not json', '{"a":1}', '"x"']) assert.deepEqual(parseChecked(raw), []);
    assert.deepEqual(parseChecked('["receipts",3,null]'), ['receipts']);
    for (const raw of [null, 'oops', 'null', '[]']) assert.deepEqual(parseForm(raw), DEFAULT_FORM);
    const form = parseForm('{"jurisdiction":"US","disruptionType":"NOPE","originAirport":"l<h>r1","destinationAirport":7}');
    assert.deepEqual(form, { ...DEFAULT_FORM, jurisdiction: 'US', originAirport: 'LHR' });
});
