import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifiedSegmentData } from '@/lib/guardian/verifiedFlight';
import type { FlightLegOption } from '@/lib/flightData/legs';

const leg = {
    origin: { iata: 'BNE' }, destination: { iata: 'SIN' },
    departureUtc: '2026-10-15T08:15:00.000Z', arrivalUtc: null,
    departureLocal: '2026-10-15T18:15', arrivalLocal: '2026-10-15T23:00',
} as unknown as FlightLegOption;

test('a verified leg keeps its local times on the segment, only beside a UTC time', () => {
    const data = verifiedSegmentData(leg, new Date('2026-10-15T00:00:00Z'))!;
    assert.equal(data.scheduledDepartureLocal, '2026-10-15T18:15');
    assert.equal(data.scheduledArrivalLocal, null);
});
