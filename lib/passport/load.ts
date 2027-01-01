// lib/passport/load.ts
//
// Server only. Reads the signed-in user's own trips and nothing else: no
// provider calls and no shared lookup cache (terms 5.8 allows totals over one
// owner's records, for that owner).

import airportData from '@/lib/passport/airports.generated.json';
import { passportFlights, type Airport, type PassportFlight, type SourceTrip } from '@/lib/passport/stats';

const DATA = airportData as unknown as Record<string, [number, number, string, string, string]>;

/** "Arnavutköy, Istanbul" and "Sydney (Mascot)" read as the city. */
const cityName = (municipality: string) => municipality.replace(/\s*\(.*\)/, '').split(',').pop()!.trim();

export function findPassportAirport(iata: string): Airport | null {
    const row = Object.hasOwn(DATA, iata) ? DATA[iata] : null;
    return row ? { lat: row[0], lon: row[1], country: row[2], name: row[3], city: cityName(row[4]) } : null;
}

interface PassportDb {
    monitoredTrip: { findMany(args: object): Promise<unknown> };
}

export async function loadPassport(userId: string, db: PassportDb, now: Date = new Date()) {
    // An empty id would match every trip in Prisma.
    if (!userId) throw new Error('loadPassport needs a user id');
    const trips = (await db.monitoredTrip.findMany({
        where: { userId },
        select: {
            id: true,
            status: true,
            updatedAt: true,
            snapshot: { select: { status: true } },
            segments: {
                select: {
                    id: true, segmentOrder: true, airlineCode: true, flightNumber: true, origin: true, destination: true,
                    departureDate: true, scheduledDepartureUtc: true, scheduledArrivalUtc: true,
                    actualDepartureUtc: true, actualArrivalUtc: true, monitorState: true,
                },
            },
        },
    })) as SourceTrip[];

    const flights: PassportFlight[] = passportFlights(trips, findPassportAirport, now);
    const airports: Record<string, Airport> = {};
    for (const iata of new Set(flights.flatMap((f) => [f.origin, f.destination]))) {
        const airport = iata ? findPassportAirport(iata) : null;
        if (airport) airports[iata] = airport;
    }
    return { flights, airports };
}
