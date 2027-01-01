import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, foldLine } from '@/lib/calendar/ics';
import { canExport, flightEvents, type CalendarSegment } from '@/lib/calendar/flightEvents';
import { exportCalendar } from '@/lib/calendar/exportCalendar';
import { findPassportAirport } from '@/lib/passport/load';
import { localWallClock, type FlightLegOption } from '@/lib/flightData/legs';
import { airportSchedule } from '@/lib/guardian/flightScheduleDisplay';

const NOW = new Date('2027-01-02T00:00:00Z');
const seg = (id: string, flight: string, origin: string, destination: string, dep: string | null, arr: string | null, extra: object = {}) => ({
    id, airlineCode: flight.slice(0, 2), flightNumber: flight.slice(2), origin, destination,
    departureDate: new Date((dep ?? '2027-01-03').slice(0, 10)),
    scheduledDepartureUtc: dep ? new Date(dep) : null, scheduledArrivalUtc: arr ? new Date(arr) : null, ...extra,
});
const BNE_SIN = seg('a', 'QF51', 'BNE', 'SIN', '2027-01-03T08:15Z', '2027-01-03T16:50Z', {
    scheduledDepartureLocal: '2027-01-03T18:15', scheduledArrivalLocal: '2027-01-04T00:50',
});
const SIN_LHR = seg('b', 'QF1', 'SIN', 'LHR', '2027-01-03T18:00Z', '2027-01-04T07:30Z', { monitorState: { status: 'cancelled' } });
const trip = (segments: CalendarSegment[], status = 'ACTIVE') => ({ status, snapshot: null, segments });

/** Undo line folding, then split into "NAME:value" lines. */
const lines = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n');

test('a calendar has UTC instants, CRLF lines and one event per flight', () => {
    const ics = buildCalendar(flightEvents(trip([BNE_SIN, SIN_LHR]), findPassportAirport, 'en'), NOW);
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
    assert.ok(!/[^\r]\n/.test(ics), 'no bare line feeds');
    const all = lines(ics);
    assert.equal(all.filter((l) => l === 'BEGIN:VEVENT').length, 2);
    assert.ok(all.includes('DTSTART:20270103T081500Z') && all.includes('DTEND:20270103T165000Z'));
    assert.ok(all.includes('UID:a@flightagent.io'));
    assert.ok(all.includes('SUMMARY:QF51 BNE → SIN'));
    assert.ok(all.includes('SUMMARY:Cancelled: QF1 SIN → LHR') && all.includes('STATUS:CANCELLED'));
    const description = all.find((l) => l.startsWith('DESCRIPTION:'))!;
    assert.match(description, /Scheduled departure: 18:15 \(2027-01-03\)\\, local time at BNE/);
    assert.match(description, /aerodatabox\.com/);
});

test('local clocks follow each airport, including daylight saving', () => {
    // Same wall time in London is a different instant in summer and winter.
    assert.equal(localWallClock({ utc: '2027-01-10T09:00:00Z' }, 'Europe/London'), '2027-01-10T09:00');
    assert.equal(localWallClock({ utc: '2027-07-10T08:00:00Z' }, 'Europe/London'), '2027-07-10T09:00');
    assert.equal(localWallClock({ utc: '2027-01-03T08:15:00Z' }, 'Australia/Brisbane'), '2027-01-03T18:15');
});

test('long lines are folded at 75 octets without splitting a character', () => {
    const folded = foldLine(`SUMMARY:${'İstanbul → '.repeat(20)}`);
    for (const line of folded.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
    assert.equal(folded.replace(/\r\n /g, ''), `SUMMARY:${'İstanbul → '.repeat(20)}`);
});

test('text cannot inject calendar properties', () => {
    const ics = buildCalendar([{ uid: 'x@f', start: NOW, end: NOW, summary: 'a;b,c\\d\r\nATTENDEE:evil', location: null, description: '', cancelled: false }], NOW);
    assert.ok(lines(ics).includes('SUMMARY:a\\;b\\,c\\\\d\\nATTENDEE:evil'));
    assert.ok(!lines(ics).some((l) => l.startsWith('ATTENDEE')));
});

test('flights without confirmed times or route are left out', () => {
    assert.equal(canExport(seg('c', 'TK1', 'IST', 'JFK', null, null)), false);
    assert.equal(canExport(seg('d', 'TK2', 'UNK', 'JFK', '2027-01-03T08:00Z', '2027-01-03T10:00Z')), false);
    assert.equal(canExport(seg('e', 'TK3', 'IST', 'JFK', '2027-01-03T10:00Z', '2027-01-03T08:00Z')), false);
    assert.deepEqual(flightEvents(trip([BNE_SIN], 'FLIGHT_NOT_FOUND'), findPassportAirport, 'en'), []);
    assert.equal(flightEvents(trip([BNE_SIN, SIN_LHR]), findPassportAirport, 'tr', 'b')[0].summary, 'İptal: QF1 SIN → LHR');
});

function fakeDb(owner = 'user-1') {
    const calls: Array<{ where: { id: string; userId: string } }> = [];
    return {
        calls,
        db: {
            monitoredTrip: {
                findFirst: async (args: object) => {
                    const query = args as { where: { id: string; userId: string } };
                    calls.push(query);
                    return query.where.userId === owner && query.where.id === 't1' ? trip([BNE_SIN, SIN_LHR]) : null;
                },
            },
        },
    };
}
const same = async <T,>(segments: readonly T[]) => [...segments];

test('only the owner can download, for one flight or the whole trip', async () => {
    const { db, calls } = fakeDb();
    const deps = { db, localTimes: same, now: NOW };

    const all = await exportCalendar({ tripId: 't1', userId: 'user-1' }, deps);
    assert.ok(all.ok && all.filename === 'flightagent-trip-2-flights-2027-01-03.ics');
    const one = await exportCalendar({ tripId: 't1', userId: 'user-1', segmentId: 'b', locale: 'xx' }, deps);
    assert.ok(one.ok && one.filename === 'flightagent-QF1-2027-01-03.ics' && !one.body.includes('QF51'));

    assert.deepEqual(calls[0].where, { id: 't1', userId: 'user-1' });
    const other = await exportCalendar({ tripId: 't1', userId: 'user-2' }, deps);
    const wrongSegment = await exportCalendar({ tripId: 't1', userId: 'user-1', segmentId: 'zz' }, deps);
    const nobody = await exportCalendar({ tripId: 't1', userId: '' }, deps);
    for (const result of [other, wrongSegment, nobody]) assert.ok(!result.ok && result.status === 404);
    assert.equal(calls.length, 4, 'no query without a user');
});

test('a download carries no scheduling method (it would require an organiser)', () => {
    assert.ok(!buildCalendar(flightEvents(trip([BNE_SIN]), findPassportAirport, 'en'), NOW).includes('METHOD'));
});

// Real instants around clock changes, overnight flights and the date line.
const zoned = (id: string, flight: string, origin: string, destination: string, dep: string, arr: string, from: string, to: string): CalendarSegment & { departureDate: Date } =>
    seg(id, flight, origin, destination, dep, arr, airportSchedule(
        { origin, destination, scheduledDepartureUtc: dep, scheduledArrivalUtc: arr },
        [{ origin: { iata: origin, timeZone: from }, destination: { iata: destination, timeZone: to }, departureUtc: dep, arrivalUtc: arr } as FlightLegOption],
    ));

const CASES = [
    // Europe moves its clocks forward at 01:00 UTC on 28 March 2027, mid-flight.
    { name: 'spring forward', s: zoned('dst1', 'BA1', 'LHR', 'IST', '2027-03-27T23:30:00Z', '2027-03-28T03:30:00Z', 'Europe/London', 'Europe/Istanbul'), local: ['2027-03-27T23:30', '2027-03-28T06:30'] },
    // ...and back at 01:00 UTC on 31 October 2027: London 01:30 happens twice.
    { name: 'autumn back', s: zoned('dst2', 'BA2', 'LHR', 'BER', '2027-10-31T00:30:00Z', '2027-10-31T02:25:00Z', 'Europe/London', 'Europe/Berlin'), local: ['2027-10-31T01:30', '2027-10-31T03:25'] },
    // Sydney has daylight saving (UTC+11) in January while Brisbane (UTC+10) never does.
    { name: 'southern summer', s: zoned('dst3', 'QF3', 'BNE', 'SYD', '2027-01-10T00:00:00Z', '2027-01-10T01:35:00Z', 'Australia/Brisbane', 'Australia/Sydney'), local: ['2027-01-10T10:00', '2027-01-10T12:35'] },
    { name: 'overnight', s: zoned('night', 'SQ4', 'SIN', 'LHR', '2027-01-03T15:45:00Z', '2027-01-04T05:55:00Z', 'Asia/Singapore', 'Europe/London'), local: ['2027-01-03T23:45', '2027-01-04T05:55'] },
    // Eastbound over the date line: lands on an earlier local date than it left.
    { name: 'date line', s: zoned('line', 'HA4', 'AKL', 'HNL', '2027-01-09T21:00:00Z', '2027-01-10T05:45:00Z', 'Pacific/Auckland', 'Pacific/Honolulu'), local: ['2027-01-10T10:00', '2027-01-09T19:45'] },
];

for (const { name, s, local } of CASES) {
    test(`time zones: ${name}`, () => {
        assert.deepEqual([s.scheduledDepartureLocal, s.scheduledArrivalLocal], local);
        const [event] = flightEvents(trip([s]), findPassportAirport, 'en');
        // The event carries the true instants, whatever the wall clocks did.
        assert.equal(event.start.getTime(), s.scheduledDepartureUtc!.getTime());
        assert.equal(event.end.getTime(), s.scheduledArrivalUtc!.getTime());
        assert.ok(event.end > event.start);
    });
}

test('a multi-segment trip keeps travel order with distinct ids', () => {
    const events = flightEvents(trip(CASES.map((c) => c.s)), findPassportAirport, 'de');
    assert.deepEqual(events.map((e) => e.uid), CASES.map((c) => `${c.s.id}@flightagent.io`));
});
