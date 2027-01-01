// lib/passport/stats.ts
//
// Flight Passport rules. Pure (safe in the browser): the caller passes the
// signed-in user's own trips and an airport lookup. Nothing is guessed: a value
// that cannot be worked out from stored data is null and counted as missing.
//
// A scheduled time that has passed does not prove a flight operated, and nothing
// here proves the user was on board. "arrived" means the provider reported the
// landing; "recorded" rests on the saved itinerary alone.

export type FlightCategory = 'arrived' | 'recorded' | 'upcoming' | 'cancelled' | 'unverified';
export type UnverifiedReason = 'unconfirmed' | 'notFound' | 'notTracked' | 'routeUnknown' | 'timesUnknown' | 'diverted';

export interface SourceSegment {
    id: string;
    segmentOrder: number;
    airlineCode: string;
    flightNumber: string;
    origin: string;
    destination: string;
    departureDate: Date;
    scheduledDepartureUtc: Date | null;
    scheduledArrivalUtc: Date | null;
    actualDepartureUtc: Date | null;
    actualArrivalUtc: Date | null;
    monitorState?: unknown;
}

export interface SourceTrip {
    id: string;
    status: string;
    updatedAt: Date;
    snapshot: { status: string | null } | null;
    segments: SourceSegment[];
}

export interface Airport { lat: number; lon: number; country: string; name: string; city: string }
export type AirportLookup = (iata: string) => Airport | null;

export interface PassportFlight {
    key: string;
    tripId: string;
    category: FlightCategory;
    reason: UnverifiedReason | null;
    flight: string;
    airline: string;
    origin: string;
    destination: string;
    /** Local departure date as entered or verified, YYYY-MM-DD. */
    date: string;
    departureMs: number | null;
    arrivalMs: number | null;
    distanceKm: number | null;
    durationMin: number | null;
    durationSource: 'reported' | 'schedule' | null;
    /** Reported arrival minus scheduled arrival; null when no arrival was reported. */
    arrivalDelayMin: number | null;
}

export const DELAY_THRESHOLD_MIN = 15;
export const LONG_DELAY_MIN = 180;
const MAX_FLIGHT_MIN = 24 * 60;
const CONNECTION_MS = 24 * 60 * 60 * 1000;

const code = (value: string) => (value ?? '').trim().toUpperCase();
const known = (value: string) => code(value) !== '' && code(value) !== 'UNK';
const time = (value: Date | null | undefined) => (value ? new Date(value).getTime() : null);

/** Past flights in the saved itineraries, verified or not. Never cancelled ones. */
export const isPast = (f: Pick<PassportFlight, 'category'>) => f.category === 'arrived' || f.category === 'recorded';

export function greatCircleKm(a: Pick<Airport, 'lat' | 'lon'>, b: Pick<Airport, 'lat' | 'lon'>): number {
    const rad = (deg: number) => (deg * Math.PI) / 180;
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
        + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return Math.round(2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h))));
}

function minutesBetween(from: number | null, to: number | null): number | null {
    if (from === null || to === null) return null;
    const minutes = Math.round((to - from) / 60000);
    return minutes > 0 && minutes <= MAX_FLIGHT_MIN ? minutes : null;
}

function classify(trip: SourceTrip, segment: SourceSegment, index: number, airports: AirportLookup, now: number): PassportFlight {
    // The first flight's observed state is the trip snapshot; later ones keep their own.
    const state = (index === 0 ? trip.snapshot : segment.monitorState) as { status?: unknown } | null | undefined;
    const status = String(state?.status ?? '').toUpperCase();

    const scheduledDeparture = time(segment.scheduledDepartureUtc);
    const scheduledArrival = time(segment.scheduledArrivalUtc);
    const actualDeparture = time(segment.actualDepartureUtc);
    const actualArrival = time(segment.actualArrivalUtc);
    const departureMs = actualDeparture ?? scheduledDeparture;
    const arrivalMs = actualArrival ?? scheduledArrival;
    const arrivalReported = actualArrival !== null || status.includes('LANDED') || status.includes('ARRIVED');

    let category: FlightCategory;
    let reason: UnverifiedReason | null = null;
    const unverified = (why: UnverifiedReason) => { category = 'unverified'; reason = why; };

    if (trip.status === 'PENDING_CONFIRMATION') unverified('unconfirmed');
    else if (trip.status === 'FLIGHT_NOT_FOUND' || trip.status === 'PENDING_VERIFICATION') unverified('notFound');
    else if (!known(segment.origin) || !known(segment.destination)) unverified('routeUnknown');
    else if (status.includes('CANCEL')) category = 'cancelled';
    else if (status.includes('DIVERT')) unverified('diverted');
    else if (trip.status === 'ARCHIVED' || trip.status === 'CANCELLED') unverified('notTracked');
    else if (departureMs === null || arrivalMs === null) unverified('timesUnknown');
    else if (arrivalReported) category = 'arrived';
    else category = arrivalMs <= now ? 'recorded' : 'upcoming';

    const from = known(segment.origin) ? airports(code(segment.origin)) : null;
    const to = known(segment.destination) ? airports(code(segment.destination)) : null;
    const reportedDuration = minutesBetween(actualDeparture, actualArrival);
    const duration = reportedDuration ?? minutesBetween(scheduledDeparture, scheduledArrival);

    return {
        key: segment.id,
        tripId: trip.id,
        category: category!,
        reason,
        flight: `${code(segment.airlineCode)}${code(segment.flightNumber)}`,
        airline: code(segment.airlineCode),
        origin: known(segment.origin) ? code(segment.origin) : '',
        destination: known(segment.destination) ? code(segment.destination) : '',
        date: new Date(segment.departureDate).toISOString().slice(0, 10),
        departureMs,
        arrivalMs,
        distanceKm: from && to ? greatCircleKm(from, to) : null,
        durationMin: duration,
        durationSource: duration === null ? null : reportedDuration !== null ? 'reported' : 'schedule',
        arrivalDelayMin: actualArrival !== null && scheduledArrival !== null ? Math.round((actualArrival - scheduledArrival) / 60000) : null,
    };
}

/** Which of two records of the same flight to keep: the one that knows the most. */
function rank(f: PassportFlight): number {
    return { arrived: 5, cancelled: 4, recorded: 3, upcoming: 2, unverified: 1 }[f.category];
}

/**
 * One entry per flight actually flown or booked: the same flight saved on two
 * trips, or under two codeshare numbers, is counted once.
 */
export function passportFlights(trips: readonly SourceTrip[], airports: AirportLookup, now: Date = new Date()): PassportFlight[] {
    const all = trips.flatMap((trip) => [...trip.segments]
        .sort((a, b) => a.segmentOrder - b.segmentOrder)
        .map((segment, index) => ({ flight: classify(trip, segment, index, airports, now.getTime()), updated: trip.updatedAt.getTime() })));
    all.sort((a, b) => rank(b.flight) - rank(a.flight) || b.updated - a.updated);

    const kept: PassportFlight[] = [];
    for (const { flight } of all) {
        const duplicate = kept.some((other) => {
            const sameRoute = other.origin === flight.origin && other.destination === flight.destination;
            const noRoute = !flight.origin || !flight.destination;
            if (other.flight === flight.flight && other.date === flight.date) return sameRoute || noRoute;
            // Codeshare: another number, same route, same departure minute.
            return sameRoute && !noRoute && flight.departureMs !== null && other.departureMs === flight.departureMs;
        });
        if (!duplicate) kept.push(flight);
    }
    return kept.sort((a, b) => b.date.localeCompare(a.date) || (b.departureMs ?? 0) - (a.departureMs ?? 0));
}

/**
 * Past flights grouped into journeys: a flight continues one when it leaves
 * from where the last landed within 24 hours and does not simply go back.
 */
export function journeys(flights: readonly PassportFlight[]): PassportFlight[][] {
    const ordered = flights.filter(isPast).sort((a, b) => a.departureMs! - b.departureMs!);
    const result: PassportFlight[][] = [];
    for (const flight of ordered) {
        const current = result[result.length - 1];
        const previous = current?.[current.length - 1];
        const gap = previous ? flight.departureMs! - previous.arrivalMs! : NaN;
        if (previous && previous.destination === flight.origin && flight.destination !== previous.origin && gap >= 0 && gap <= CONNECTION_MS) {
            current.push(flight);
        } else {
            result.push([flight]);
        }
    }
    return result;
}

export interface Ranked { code: string; count: number }

const ranked = (values: string[]): Ranked[] => {
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].map(([value, count]) => ({ code: value, count })).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export const yearsOf = (flights: readonly PassportFlight[]) =>
    [...new Set(flights.map((f) => f.date.slice(0, 4)))].sort().reverse();

export const inYear = (flights: readonly PassportFlight[], year: string | null) =>
    year ? flights.filter((f) => f.date.startsWith(year)) : [...flights];

export function summarize(all: readonly PassportFlight[], airports: AirportLookup, year: string | null = null) {
    const flights = inYear(all, year);
    const past = flights.filter(isPast);
    const verified = past.filter((f) => f.category === 'arrived');
    const cancelled = flights.filter((f) => f.category === 'cancelled').length;
    // Journeys are built from every flight so a New Year connection is not split in two.
    const trips = journeys(all).filter((legs) => !year || legs[0].date.startsWith(year));

    // A connection airport is only passed through.
    const stops = new Set<string>();
    const transit = new Set<string>();
    for (const legs of journeys(all)) {
        legs.forEach((leg, i) => {
            if (year && !leg.date.startsWith(year)) return;
            (i === 0 ? stops : transit).add(leg.origin);
            (i === legs.length - 1 ? stops : transit).add(leg.destination);
        });
    }
    const codes = [...new Set([...stops, ...transit])];
    const countryOf = (iata: string) => airports(iata)?.country ?? null;
    const countries = [...new Set(codes.map(countryOf).filter((c): c is string => Boolean(c)))].sort();
    const visitedCountries = new Set([...stops].map(countryOf));

    const withDistance = past.filter((f) => f.distanceKm !== null).sort((a, b) => b.distanceKm! - a.distanceKm!);
    const minutes = (source: 'reported' | 'schedule') => sum(past.filter((f) => f.durationSource === source).map((f) => f.durationMin!));
    const arrivals = past.filter((f) => f.arrivalDelayMin !== null);
    const delayed = arrivals.filter((f) => f.arrivalDelayMin! >= DELAY_THRESHOLD_MIN);

    return {
        past: past.length,
        verified: verified.length,
        verifiedDistanceKm: sum(verified.map((f) => f.distanceKm ?? 0)),
        journeys: trips.length,
        connections: sum(trips.map((legs) => legs.length - 1)),
        upcoming: flights.filter((f) => f.category === 'upcoming').length,
        cancelled,
        unverified: flights.filter((f) => f.category === 'unverified').length,
        distanceKm: sum(withDistance.map((f) => f.distanceKm!)),
        distanceMissing: past.length - withDistance.length,
        reportedMinutes: minutes('reported'),
        scheduleMinutes: minutes('schedule'),
        durationMissing: past.filter((f) => f.durationMin === null).length,
        airports: codes.length,
        countries,
        transitOnlyCountries: countries.filter((c) => !visitedCountries.has(c)),
        topAirlines: ranked(past.map((f) => f.airline)).slice(0, 5),
        topAirports: ranked(past.flatMap((f) => [f.origin, f.destination])).slice(0, 5),
        longest: withDistance[0] ?? null,
        shortest: withDistance.length > 1 ? withDistance[withDistance.length - 1] : null,
        delays: {
            reported: arrivals.length,
            noReport: past.length - arrivals.length,
            delayed: delayed.length,
            long: arrivals.filter((f) => f.arrivalDelayMin! >= LONG_DELAY_MIN).length,
            totalMinutes: sum(delayed.map((f) => f.arrivalDelayMin!)),
        },
    };
}

export type PassportSummary = ReturnType<typeof summarize>;

export function annual(all: readonly PassportFlight[], airports: AirportLookup) {
    return yearsOf(all.filter((f) => isPast(f) || f.category === 'cancelled')).map((year) => {
        const s = summarize(all, airports, year);
        return { year, flights: s.past, verified: s.verified, distanceKm: s.distanceKm, minutes: s.reportedMinutes + s.scheduleMinutes, cancelled: s.cancelled };
    });
}

export interface Route { a: string; b: string; count: number }

/** Past routes, both directions together, for the map. */
export function routes(flights: readonly PassportFlight[]): Route[] {
    return ranked(flights.filter(isPast).map((f) => [f.origin, f.destination].sort().join('-')))
        .map(({ code: pair, count }) => { const [a, b] = pair.split('-'); return { a, b, count }; });
}
