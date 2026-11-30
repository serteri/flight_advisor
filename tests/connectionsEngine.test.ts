import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { AIRPORTS, findAirport, getAirportProfile, type TransferType } from '@/lib/connections/airports';
import { assessConnection, MAX_LAYOVER_MINUTES, riskFor, type ConnectionInput } from '@/lib/connections/engine';

const TYPES: TransferType[] = ['DOM_TO_DOM', 'DOM_TO_INT', 'INT_TO_DOM', 'INT_TO_INT'];
const base: ConnectionInput = {
    airportCode: 'AMS', layoverMinutes: 90, transferType: 'INT_TO_INT',
    ticketType: 'SINGLE_TICKET', terminalChange: 'SAME', hasCheckedBag: false,
};
const run = (over: Partial<ConnectionInput> = {}) => assessConnection({ ...base, ...over });
const keys = (over: Partial<ConnectionInput>) => run(over).steps.map((s) => s.key);

test('dataset: all requested hubs, unique, complete', () => {
    const wanted = 'IST SAW LHR LGW FRA MUC CDG AMS ZRH VIE MAD FCO DXB DOH AUH SIN HKG HND NRT JFK EWR ORD ATL LAX SYD MEL BNE AKL'.split(' ');
    assert.deepEqual(AIRPORTS.map((a) => a.iata).sort(), [...wanted].sort());
    for (const a of AIRPORTS) {
        assert.ok(a.name && a.city && a.country && a.terminals && a.borderNote, a.iata);
        assert.ok(a.tips.length >= 2 && a.tips.length <= 3, a.iata);
    }
});

test('every airport and option: positive steps that add up to the requirement', () => {
    for (const airport of [...AIRPORTS.map((a) => a.iata), 'ZZZ']) {
        for (const transferType of TYPES) {
            for (const ticketType of ['SINGLE_TICKET', 'SELF_TRANSFER'] as const) {
                for (const hasCheckedBag of [false, true]) {
                    const r = run({ airportCode: airport, transferType, ticketType, hasCheckedBag, terminalChange: 'DIFFERENT' });
                    assert.ok(r.steps.every((s) => s.minutes > 0), `${airport} ${transferType}`);
                    assert.equal(r.requiredMinutes, r.steps.reduce((n, s) => n + s.minutes, 0));
                    assert.equal(r.bufferMinutes, r.layoverMinutes - r.requiredMinutes);
                }
            }
        }
    }
});

test('plain single-ticket connection requires exactly the airport baseline', () => {
    for (const transferType of TYPES) assert.equal(run({ transferType }).requiredMinutes, findAirport('AMS')!.mct[transferType]);
});

test('all four risk levels and their boundaries, single ticket (AMS needs 50)', () => {
    const level = (layoverMinutes: number) => run({ layoverMinutes }).riskLevel;
    assert.equal(level(80), 'LOW');
    assert.equal(level(79), 'MODERATE');
    assert.equal(level(50), 'MODERATE');
    assert.equal(level(49), 'HIGH');
    assert.equal(level(35), 'HIGH');
    assert.equal(level(34), 'CRITICAL');
    assert.equal(level(1), 'CRITICAL');
    assert.equal(run({ layoverMinutes: 1 }).bufferMinutes, -49);
});

test('self-transfer needs more margin', () => {
    assert.deepEqual([60, 59, 30, 29, 0, -1].map((b) => riskFor(b, 'SELF_TRANSFER')),
        ['LOW', 'MODERATE', 'MODERATE', 'HIGH', 'HIGH', 'CRITICAL']);
});

test('self-transfer with a checked bag is penalised with reclaim, re-drop and the deadline', () => {
    const through = run({ hasCheckedBag: true });
    const noBag = run({ ticketType: 'SELF_TRANSFER' });
    const bag = run({ ticketType: 'SELF_TRANSFER', hasCheckedBag: true });
    assert.equal(noBag.requiredMinutes, through.requiredMinutes + 20);
    // 50 baseline - 20 gate + 25 reclaim + 10 drop + 60 deadline
    assert.equal(bag.requiredMinutes, 125);
    assert.ok(bag.steps.some((s) => s.key === 'BAG_RECLAIM') && !bag.steps.some((s) => s.key === 'CHECK_IN'));
    assert.equal(run({ layoverMinutes: 90, ticketType: 'SELF_TRANSFER', hasCheckedBag: true }).riskLevel, 'CRITICAL');
    assert.equal(run({ transferType: 'DOM_TO_DOM', ticketType: 'SELF_TRANSFER', hasCheckedBag: true }).steps.at(-1)!.minutes, 45);
});

test('mandatory bag reclaim applies on one ticket only where the airport requires it', () => {
    assert.ok(keys({ airportCode: 'JFK', hasCheckedBag: true }).includes('BAG_RECLAIM'));
    assert.ok(keys({ airportCode: 'SYD', transferType: 'INT_TO_DOM', hasCheckedBag: true }).includes('BAG_RECLAIM'));
    assert.ok(!keys({ airportCode: 'SYD', hasCheckedBag: true }).includes('BAG_RECLAIM'));
    assert.ok(!keys({ airportCode: 'JFK', hasCheckedBag: false }).includes('BAG_RECLAIM'));
    assert.ok(!keys({ airportCode: 'JFK', transferType: 'DOM_TO_INT', hasCheckedBag: true }).includes('BAG_RECLAIM'));
});

test('terminal change: full when different, half when unknown, nothing in a single terminal', () => {
    const need = (airportCode: string, terminalChange: ConnectionInput['terminalChange']) => run({ airportCode, terminalChange }).requiredMinutes;
    const extra = findAirport('LHR')!.terminalChangeMinutes;
    assert.equal(need('LHR', 'DIFFERENT') - need('LHR', 'SAME'), extra);
    assert.equal(need('LHR', 'UNKNOWN') - need('LHR', 'SAME'), Math.ceil(extra / 2));
    assert.equal(need('AMS', 'DIFFERENT'), need('AMS', 'SAME'));
});

test('unlisted airport: labelled generic, cautious profile', () => {
    const r = run({ airportCode: 'xyz' });
    assert.equal(r.airport.iata, 'XYZ');
    assert.equal(r.airport.generic, true);
    assert.match(r.warnings.join(' '), /Generic estimate/);
    assert.equal(r.requiredMinutes, 90);
    assert.equal(getAirportProfile('ist').generic, undefined);
});

test('checklist matches the ticket type, and domestic choices at hubs without them warn', () => {
    assert.match(run().checklist.join(' '), /Single ticket/);
    assert.match(run({ ticketType: 'SELF_TRANSFER' }).checklist.join(' '), /Separate tickets/);
    assert.match(run({ layoverMinutes: 10 }).checklist.join(' '), /Do not rely/);
    assert.match(run({ airportCode: 'SIN', transferType: 'DOM_TO_INT' }).warnings.join(' '), /no regular domestic/);
});

test('invalid input is rejected; the limits are accepted', () => {
    for (const layoverMinutes of [0, -5, 1.5, NaN, MAX_LAYOVER_MINUTES + 1]) {
        assert.throws(() => run({ layoverMinutes }), RangeError);
    }
    for (const airportCode of ['', 'IS', 'ISTX', '12A']) assert.throws(() => run({ airportCode }), RangeError);
    assert.equal(run({ layoverMinutes: MAX_LAYOVER_MINUTES }).riskLevel, 'LOW');
});

test('the module makes no network or provider calls', () => {
    for (const file of ['lib/connections/airports.ts', 'lib/connections/engine.ts']) {
        assert.doesNotMatch(readFileSync(file, 'utf8'), /fetch\(|axios|aerodatabox|flightData|prisma/i, file);
    }
});
