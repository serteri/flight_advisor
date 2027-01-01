import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, foldLine } from '@/lib/calendar/ics';
import { canExport, flightEvents, type CalendarSegment } from '@/lib/calendar/flightEvents';
import { exportCalendar } from '@/lib/calendar/exportCalendar';
import { findPassportAirport } from '@/lib/passport/load';
import { localWallClock } from '@/lib/flightData/legs';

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
