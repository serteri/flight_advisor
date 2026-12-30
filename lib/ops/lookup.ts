// lib/ops/lookup.ts
//
// Initial flight facts for a guest flight, through the existing AeroDataBox
// client (lib/flightData/client.ts) - so mocks outside production, the monthly
// quota policy and error codes all apply unchanged. Kind FORM_LOOKUP: a
// convenience lookup that gives way once the quota is critical, leaving the
// remaining calls to trip monitoring.

import { lookupFlight, lookupFlightLegs, type FlightLookupResult } from '@/lib/flightData/client';

export interface OpsLookupClient {
    lookupFlight: typeof lookupFlight;
    lookupFlightLegs: typeof lookupFlightLegs;
}

const realClient: OpsLookupClient = { lookupFlight, lookupFlightLegs };

/**
 * One provider call normally. A flight number that flies several legs a day
 * can only be told apart by airport: when the caller named the arrival airport
 * and the first answer is another leg, the legs are listed (one more call) to
 * find that leg's origin, then that leg is read.
 */
export async function lookupOpsFlight(
    flightNumber: string,
    date: string,
    arrivalAirport: string | null,
    client: OpsLookupClient = realClient,
): Promise<FlightLookupResult> {
    const first = await client.lookupFlight(flightNumber, date, 'FORM_LOOKUP');
    if (!first.ok || !arrivalAirport || first.flight.destination.iata === arrivalAirport) return first;

    const legs = await client.lookupFlightLegs(flightNumber, date);
    if (!legs.ok) return legs;
    const leg = legs.legs.find((l) => l.destination.iata === arrivalAirport);
    if (!leg || !leg.origin.iata) {
        return { ok: false, code: 'NOT_FOUND', message: `${flightNumber} does not arrive at ${arrivalAirport} on ${date}` };
    }
    return client.lookupFlight(flightNumber, date, 'FORM_LOOKUP', { leg: { origin: leg.origin.iata, destination: arrivalAirport } });
}
