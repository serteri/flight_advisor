import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findPassportAirport, loadPassport } from '@/lib/passport/load';
import { annual, greatCircleKm, journeys, passportFlights, routes, summarize, type SourceSegment, type SourceTrip } from '@/lib/passport/stats';

const NOW = new Date('2027-01-02T00:00:00Z');
let n = 0;

function seg(flight: string, origin: string, destination: string, dep: string | null, arr: string | null, extra: Partial<SourceSegment> = {}): SourceSegment {
    return {
        id: `s${++n}`, segmentOrder: 0, airlineCode: flight.slice(0, 2), flightNumber: flight.slice(2), origin, destination,
        departureDate: new Date(`${(dep ?? '2026-05-01').slice(0, 10)}T00:00:00Z`),
        scheduledDepartureUtc: dep ? new Date(dep) : null, scheduledArrivalUtc: arr ? new Date(arr) : null,
        actualDepartureUtc: null, actualArrivalUtc: null, ...extra,
    };
}
const trip = (segments: SourceSegment[], extra: Partial<SourceTrip> = {}): SourceTrip => ({
    id: `t${++n}`, status: 'COMPLETED', updatedAt: NOW, snapshot: null,
    segments: segments.map((s, i) => ({ ...s, segmentOrder: i })), ...extra,
});
const flights = (...trips: SourceTrip[]) => passportFlights(trips, findPassportAirport, NOW);
const BNE_SIN = () => seg('QF51', 'BNE', 'SIN', '2026-03-01T01:00Z', '2026-03-01T09:00Z');

test('the airport data has current hub locations and great-circle distances', () => {
    assert.ok(Math.abs(findPassportAirport('IST')!.lat - 41.26) < 0.1, 'not the old Atatürk airport');
    assert.equal(findPassportAirport('DOH')!.country, 'QA');
    assert.equal(findPassportAirport('__proto__'), null);
    const km = greatCircleKm(findPassportAirport('LHR')!, findPassportAirport('JFK')!);
    assert.ok(km > 5500 && km < 5600, String(km));
});

test('completed, upcoming, cancelled and unverified flights are kept apart', () => {
    const list = flights(
        trip([BNE_SIN()]),
        trip([seg('QF1', 'SYD', 'SIN', '2027-02-01T01:00Z', '2027-02-01T09:00Z')], { status: 'ACTIVE' }),
        trip([seg('EK1', 'DXB', 'LHR', '2026-04-01T01:00Z', '2026-04-01T09:00Z')], { snapshot: { status: 'cancelled' } }),
        trip([seg('TK1', 'IST', 'JFK', '2026-05-01T01:00Z', '2026-05-01T12:00Z')], { status: 'PENDING_CONFIRMATION' }),
        trip([seg('TK2', 'UNK', 'UNK', null, null)]),
        trip([seg('TK3', 'IST', 'LHR', null, null)]),
        trip([seg('TK4', 'IST', 'CDG', '2026-06-01T01:00Z', '2026-06-01T05:00Z')], { status: 'FLIGHT_NOT_FOUND' }),
        trip([seg('TK5', 'IST', 'AMS', '2026-07-01T01:00Z', '2026-07-01T05:00Z')], { status: 'CANCELLED' }),
    );
    const s = summarize(list, findPassportAirport);
    assert.deepEqual([s.past, s.upcoming, s.cancelled, s.unverified], [1, 1, 1, 5]);
    assert.deepEqual(list.filter((f) => f.reason).map((f) => f.reason).sort(), ['notFound', 'notTracked', 'routeUnknown', 'timesUnknown', 'unconfirmed']);
    assert.equal(s.airports, 2, 'only past flights count');
});

test('a flight saved twice or under a codeshare number is counted once', () => {
    const reported = seg('QF51', 'BNE', 'SIN', '2026-03-01T01:00Z', '2026-03-01T09:00Z', { actualArrivalUtc: new Date('2026-03-01T09:30Z') });
    const list = flights(
        trip([BNE_SIN()]),
        trip([reported]),
        trip([seg('EK5051', 'BNE', 'SIN', '2026-03-01T01:00Z', '2026-03-01T09:00Z')]),
        trip([seg('QF51', 'UNK', 'UNK', '2026-03-01T01:00Z', null)], { status: 'PENDING_CONFIRMATION' }),
    );
    assert.equal(list.length, 1);
    assert.equal(list[0].arrivalDelayMin, 30, 'the record that knows more is kept');
});

test('a connection is one journey and a return is not a connection', () => {
    const list = flights(
        trip([BNE_SIN(), seg('QF1', 'SIN', 'LHR', '2026-03-01T14:00Z', '2026-03-02T04:00Z')]),
        trip([seg('QF2', 'LHR', 'SIN', '2026-03-02T12:00Z', '2026-03-03T02:00Z')]),
    );
    assert.deepEqual(journeys(list).map((j) => j.length), [2, 1]);
    const s = summarize(list, findPassportAirport);
    assert.deepEqual([s.past, s.journeys, s.connections, s.airports], [3, 2, 1, 3]);
    assert.deepEqual(s.transitOnlyCountries, [], 'Singapore was also an end of the return journey');
    assert.equal(routes(list).find((r) => r.a === 'LHR')!.count, 2);
});

test('a country passed through only on a connection is marked as such', () => {
    const list = flights(trip([BNE_SIN(), seg('QF1', 'SIN', 'LHR', '2026-03-01T14:00Z', '2026-03-02T04:00Z')]));
    assert.deepEqual(summarize(list, findPassportAirport).transitOnlyCountries, ['SG']);
});

test('delays come only from reported arrivals; schedule-only values are labelled', () => {
    const late = seg('EK1', 'DXB', 'LHR', '2026-04-01T01:00Z', '2026-04-01T08:00Z', {
        actualDepartureUtc: new Date('2026-04-01T02:00Z'), actualArrivalUtc: new Date('2026-04-01T11:20Z'),
    });
    const s = summarize(flights(trip([late]), trip([BNE_SIN()])), findPassportAirport);
    assert.deepEqual(s.delays, { reported: 1, noReport: 1, delayed: 1, long: 1, totalMinutes: 200 });
    assert.equal(s.reportedMinutes, 560);
    assert.equal(s.scheduleMinutes, 480);
    assert.equal(s.verified, 1);
});

test('an elapsed schedule is not a verified flight and cancellations add nothing', () => {
    const landed = seg('QF1', 'SIN', 'LHR', '2026-03-01T14:00Z', '2026-03-02T04:00Z', { actualArrivalUtc: new Date('2026-03-02T04:00Z') });
    const cancelled = seg('EK1', 'DXB', 'LHR', '2026-04-01T01:00Z', '2026-04-01T09:00Z');
    const list = flights(trip([BNE_SIN()]), trip([landed]), trip([cancelled], { snapshot: { status: 'cancelled' } }));
    assert.deepEqual(list.map((f) => f.category).sort(), ['arrived', 'cancelled', 'recorded']);
    const s = summarize(list, findPassportAirport);
    const km = (f: string) => list.find((x) => x.flight === f)!.distanceKm!;
    assert.deepEqual([s.past, s.verified, s.cancelled], [2, 1, 1]);
    assert.equal(s.distanceKm, km('QF51') + km('QF1'));
    assert.equal(s.verifiedDistanceKm, km('QF1'));
    assert.equal(s.reportedMinutes + s.scheduleMinutes, 480 + 840);
    assert.ok(!routes(list).some((r) => r.a === 'DXB'), 'a cancelled route is not drawn');
    assert.ok(!s.countries.includes('AE'));
});

test('unknown airports add no distance and year filtering works', () => {
    const list = flights(
        trip([BNE_SIN()]),
        trip([seg('ZZ1', 'QQQ', 'SIN', '2025-03-01T01:00Z', '2025-03-01T03:00Z')]),
    );
    const s = summarize(list, findPassportAirport, '2025');
    assert.deepEqual([s.past, s.distanceKm, s.distanceMissing], [1, 0, 1]);
    assert.deepEqual(annual(list, findPassportAirport).map((y) => [y.year, y.flights]), [['2026', 1], ['2025', 1]]);
    assert.equal(summarize(list, findPassportAirport, '2026').longest!.flight, 'QF51');
});

test('only the signed-in user’s trips are read', async () => {
    const calls: Array<{ where: unknown }> = [];
    const db = { monitoredTrip: { findMany: async (args: object) => { calls.push(args as { where: unknown }); return [trip([BNE_SIN()])]; } } };
    const result = await loadPassport('user-1', db, NOW);
    assert.deepEqual(calls.map((c) => c.where), [{ userId: 'user-1' }]);
    assert.deepEqual(Object.keys(result.airports).sort(), ['BNE', 'SIN']);
    await assert.rejects(loadPassport('', db, NOW));
    assert.equal(calls.length, 1, 'no query without a user');
});
