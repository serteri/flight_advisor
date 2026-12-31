// lib/connections/airports.ts
//
// Curated hub data for the Connection Risk Checker.
//
// The minute values are FlightAgent PLANNING ESTIMATES for an ordinary day.
// They are not the official Minimum Connection Times airlines file, which vary
// by airline, terminal pair and route. They exclude checked-bag handling, which
// the engine adds separately. Review them when an airport changes its layout.

import type { SourceLink } from '@/lib/sources';

export type TransferType = 'DOM_TO_DOM' | 'DOM_TO_INT' | 'INT_TO_DOM' | 'INT_TO_INT';

export interface AirportProfile {
    iata: string;
    name: string;
    city: string;
    country: string;
    terminals: string;
    /** Baseline minutes, same terminal, bags checked through. */
    mct: Record<TransferType, number>;
    /** Added when arrival and departure terminals differ. */
    terminalChangeMinutes: number;
    /** False where there are no domestic flights to speak of. */
    hasDomestic: boolean;
    /** Arriving international passengers must collect checked bags here, even on one ticket. */
    bagReclaim: { INT_TO_DOM: boolean; INT_TO_INT: boolean };
    borderNote: string;
    tips: string[];
    /** True for the fallback used for airports not in this list. */
    generic?: boolean;
}

type Minutes = [domDom: number, domInt: number, intDom: number, intInt: number];

interface Options { noDomestic?: boolean; reclaim?: 'INT_TO_DOM' | 'ALL_INTERNATIONAL' }

function hub(
    iata: string, name: string, city: string, country: string, terminals: string, m: Minutes,
    terminalChangeMinutes: number, borderNote: string, tips: string[], options: Options = {},
): AirportProfile {
    return {
        iata, name, city, country, terminals,
        mct: { DOM_TO_DOM: m[0], DOM_TO_INT: m[1], INT_TO_DOM: m[2], INT_TO_INT: m[3] },
        terminalChangeMinutes,
        hasDomestic: !options.noDomestic,
        bagReclaim: { INT_TO_DOM: Boolean(options.reclaim), INT_TO_INT: options.reclaim === 'ALL_INTERNATIONAL' },
        borderNote, tips,
    };
}

const SCHENGEN = 'Passport control applies when moving between Schengen and non-Schengen flights; Schengen-to-Schengen transfers skip it.';
const US_BORDER = 'Every international arrival clears US immigration and customs here, collects checked bags, re-drops them and passes security again.';
const AU_NZ = (country: string) => `International arrivals continuing domestically clear ${country} immigration and biosecurity with their bags before re-checking them.`;

export const AIRPORTS: readonly AirportProfile[] = [
    hub('IST', 'Istanbul Airport', 'Istanbul', 'Türkiye', 'One very large terminal; separate domestic and international areas.', [45, 75, 90, 75], 0,
        'International-to-domestic passengers clear Turkish passport control during the transfer.',
        ['Walking times between far gates can be long; head to your gate area first.', 'Follow the transfer signs rather than the arrivals exit.', 'Check whether your booking tags bags to the final destination.']),
    hub('SAW', 'Istanbul Sabiha Gökçen', 'Istanbul', 'Türkiye', 'One terminal building with domestic and international areas.', [45, 70, 80, 70], 5,
        'International-to-domestic passengers clear Turkish passport control during the transfer.',
        ['Many itineraries here are low-cost and unprotected: check your ticket type.', 'Allow for queues at passport control in peak periods.']),
    hub('LHR', 'London Heathrow', 'London', 'United Kingdom', 'Terminals 2, 3, 4 and 5, with transfers between them by bus or train.', [60, 75, 90, 75], 30,
        'Arrivals continuing to UK domestic flights pass UK border control; international transfers usually stay airside but are security screened again.',
        ['Follow the purple Flight Connections signs.', 'Check both terminal numbers before you fly.', 'Security cut-off times for connections are enforced strictly.']),
    hub('LGW', 'London Gatwick', 'London', 'United Kingdom', 'North and South terminals linked by a shuttle train.', [45, 70, 90, 75], 20,
        'Many connections require entering the UK, so check visa requirements and passport queues.',
        ['Confirm whether your airline offers an airside connection here.', 'Allow for the inter-terminal shuttle if your terminals differ.']),
    hub('FRA', 'Frankfurt Airport', 'Frankfurt', 'Germany', 'Terminals 1 and 2, plus Terminal 3 on the south side; check your departure terminal.', [45, 60, 60, 60], 25, SCHENGEN,
        ['Distances between concourses are long; keep moving after landing.', 'Use the signed connection routes and the inter-terminal train.']),
    hub('MUC', 'Munich Airport', 'Munich', 'Germany', 'Terminal 1, Terminal 2 and a Terminal 2 satellite.', [35, 45, 45, 45], 30, SCHENGEN,
        ['Connections within Terminal 2 are usually straightforward.', 'Changing between Terminals 1 and 2 means going landside.']),
    hub('CDG', 'Paris Charles de Gaulle', 'Paris', 'France', 'Terminals 1, 2 (several halls, A–G) and 3.', [60, 75, 90, 75], 30, SCHENGEN,
        ['Note the hall letter in Terminal 2, not only the terminal number.', 'Budget extra time for shuttle buses and repeated security.']),
    hub('AMS', 'Amsterdam Schiphol', 'Amsterdam', 'Netherlands', 'One terminal with several piers.', [40, 50, 50, 50], 0, SCHENGEN,
        ['Pier-to-pier walks can take 20 minutes or more.', 'Check transfer screens for your gate before leaving the arrival pier.']),
    hub('ZRH', 'Zurich Airport', 'Zurich', 'Switzerland', 'One connected complex; the E gates are reached by underground train.', [35, 40, 45, 40], 5, SCHENGEN,
        ['Add a few minutes for the train to the E gates.', 'Follow your gate letter from the moment you land.']),
    hub('VIE', 'Vienna Airport', 'Vienna', 'Austria', 'Linked terminals with separate Schengen and non-Schengen gate areas.', [30, 35, 40, 35], 10, SCHENGEN,
        ['Compact layout, but passport queues can still bunch up.', 'Check whether your gate is in the Schengen or non-Schengen area.']),
    hub('MAD', 'Madrid Barajas', 'Madrid', 'Spain', 'Terminals 1–3 together; Terminal 4 and its satellite 4S are separate.', [50, 65, 70, 65], 40, SCHENGEN,
        ['Moving between T1–T3 and T4 takes a shuttle bus ride.', 'T4 to T4S uses an automated train; allow time for it.']),
    hub('FCO', 'Rome Fiumicino', 'Rome', 'Italy', 'Terminals 1 and 3 with several boarding areas.', [45, 60, 70, 60], 15, SCHENGEN,
        ['Check your boarding area letter; some are reached by train.', 'Queues at passport control vary a lot through the day.']),
    hub('DXB', 'Dubai International', 'Dubai', 'United Arab Emirates', 'Terminals 1, 2 and 3; Terminal 2 is separate from the others.', [60, 75, 75, 75], 45,
        'Airside transfers stay outside UAE immigration; changing to or from Terminal 2 can require different procedures.',
        ['Ask your airline how to reach Terminal 2 if your ticket involves it.', 'Gates can close well before departure; check your boarding pass.'], { noDomestic: true }),
    hub('DOH', 'Doha Hamad', 'Doha', 'Qatar', 'One terminal with several concourses.', [45, 60, 60, 60], 0,
        'International transfers stay airside and pass transfer security.',
        ['Allow time for the transfer security queue.', 'Use the internal train for distant gates.'], { noDomestic: true }),
    hub('AUH', 'Abu Dhabi Zayed International', 'Abu Dhabi', 'United Arab Emirates', 'One main passenger terminal (Terminal A).', [45, 60, 60, 60], 0,
        'International transfers stay airside. US-bound flights may add US preclearance here.',
        ['Add generous time if continuing to the United States.', 'Gate areas are spread out; check walking times.'], { noDomestic: true }),
    hub('SIN', 'Singapore Changi', 'Singapore', 'Singapore', 'Terminals 1–4; Terminal 4 is separate and reached by shuttle.', [45, 60, 60, 60], 30,
        'Transfers normally stay airside without Singapore immigration; self-transfers with bags must enter Singapore.',
        ['Check whether your flights use Terminal 4.', 'Security is often at the gate, so arrive before it closes.'], { noDomestic: true }),
    hub('HKG', 'Hong Kong International', 'Hong Kong', 'Hong Kong SAR', 'A main terminal with satellite and midfield concourses.', [45, 60, 60, 60], 10,
        'Transfers normally stay airside; self-transfers with bags must pass Hong Kong immigration.',
        ['Follow transfer signs to the security checkpoint.', 'Allow for the train to distant concourses.'], { noDomestic: true }),
    hub('HND', 'Tokyo Haneda', 'Tokyo', 'Japan', 'Terminals 1 and 2 (mainly domestic) and Terminal 3 (international).', [40, 75, 90, 60], 30,
        'International-to-domestic passengers clear Japanese immigration and customs with their bags.',
        ['Use the free inter-terminal bus between Terminal 3 and Terminals 1 and 2.', 'Confirm which domestic terminal your airline uses.'], { reclaim: 'INT_TO_DOM' }),
    hub('NRT', 'Tokyo Narita', 'Tokyo', 'Japan', 'Terminals 1, 2 and 3, linked by shuttle bus.', [45, 80, 90, 60], 30,
        'International-to-domestic passengers clear Japanese immigration and customs with their bags.',
        ['Check that your connection is not from Haneda, a different airport.', 'Allow for the shuttle bus between terminals.'], { reclaim: 'INT_TO_DOM' }),
    hub('JFK', 'New York John F. Kennedy', 'New York', 'United States', 'Several separate terminals connected by AirTrain; layouts are changing during redevelopment.', [60, 75, 120, 120], 45, US_BORDER,
        ['Changing terminals usually means going landside and through security again.', 'Check the current terminal for both flights shortly before travel.'], { reclaim: 'ALL_INTERNATIONAL' }),
    hub('EWR', 'Newark Liberty', 'Newark', 'United States', 'Terminals A, B and C, connected by train or bus.', [50, 70, 110, 110], 35, US_BORDER,
        ['Check whether you can change terminals airside.', 'Ground delays are possible; leave margin.'], { reclaim: 'ALL_INTERNATIONAL' }),
    hub('ORD', "Chicago O'Hare", 'Chicago', 'United States', 'Terminals 1, 2, 3 and international Terminal 5.', [50, 70, 110, 110], 30, US_BORDER,
        ['International arrivals commonly use Terminal 5, away from many domestic gates.', 'Weather can disrupt schedules in winter and summer.'], { reclaim: 'ALL_INTERNATIONAL' }),
    hub('ATL', 'Atlanta Hartsfield-Jackson', 'Atlanta', 'United States', 'Domestic and international terminals with parallel concourses linked by the Plane Train.', [45, 60, 100, 100], 20, US_BORDER,
        ['Use the Plane Train between concourses.', 'Follow the connecting-flights route after customs.'], { reclaim: 'ALL_INTERNATIONAL' }),
    hub('LAX', 'Los Angeles International', 'Los Angeles', 'United States', 'Numbered terminals plus the Tom Bradley International Terminal around a central road loop.', [60, 75, 120, 120], 40, US_BORDER,
        ['Check whether an airside walkway or bus links your two terminals.', 'Road traffic makes landside terminal changes slow.'], { reclaim: 'ALL_INTERNATIONAL' }),
    hub('SYD', 'Sydney Kingsford Smith', 'Sydney', 'Australia', 'International Terminal 1 is apart from domestic Terminals 2 and 3.', [35, 75, 90, 60], 40, AU_NZ('Australian'),
        ['Between T1 and T2/T3 allow for a transfer bus or train.', 'Declare food and other items carefully; biosecurity checks take time.'], { reclaim: 'INT_TO_DOM' }),
    hub('MEL', 'Melbourne Airport', 'Melbourne', 'Australia', 'Terminals 1–4 within walking distance; Terminal 2 is international.', [35, 70, 90, 60], 15, AU_NZ('Australian'),
        ['Terminals are walkable but queues add up.', 'Budget carriers may use a more distant terminal.'], { reclaim: 'INT_TO_DOM' }),
    hub('BNE', 'Brisbane Airport', 'Brisbane', 'Australia', 'Separate international and domestic terminals linked by train and bus.', [35, 70, 90, 60], 30, AU_NZ('Australian'),
        ['The two terminals are not walkable; check transfer transport times.', 'Ask your airline about transfer bus eligibility.'], { reclaim: 'INT_TO_DOM' }),
    hub('AKL', 'Auckland Airport', 'Auckland', 'New Zealand', 'Separate international and domestic terminals linked by bus and a walkway.', [35, 70, 90, 60], 30, AU_NZ('New Zealand'),
        ['Allow for the walk or bus between terminals.', 'Biosecurity inspection can take a while after long-haul arrivals.'], { reclaim: 'INT_TO_DOM' }),
];

/** The airport's own page for the ten main hubs. The minute values above are
 *  FlightAgent estimates and were not taken from these pages. */
export const AIRPORT_SOURCES: Readonly<Record<string, SourceLink>> = {
    IST: { label: 'Istanbul Airport: official website', href: 'https://www.istairport.com/en' },
    LHR: { label: 'Heathrow: connecting flights', href: 'https://www.heathrow.com/connecting-flights' },
    FRA: { label: 'Frankfurt Airport: transferring', href: 'https://www.frankfurt-airport.com/en/flights-and-transfer/transferring-at-fra.html' },
    DXB: { label: 'Dubai Airports: transfers', href: 'https://www.dubaiairports.ae/information/transfers' },
    DOH: { label: 'Hamad International: transfers', href: 'https://dohahamadairport.com/airport-guide/at-the-airport/transfers' },
    SIN: { label: 'Changi Airport: transit guide', href: 'https://www.changiairport.com/au/en/fly/transit-guide.html' },
    AMS: { label: 'Schiphol: transfers', href: 'https://www.schiphol.nl/en/transfers/' },
    CDG: { label: 'Paris Aéroport: connections', href: 'https://www.parisaeroport.fr/en/passengers/flights/connections' },
    HKG: { label: 'Hong Kong International: transfer and transit', href: 'https://www.hongkongairport.com/en/passenger-guide/transfer-transit/index.page' },
    HND: { label: 'Haneda Airport: connecting flights', href: 'https://tokyo-haneda.com/en/flight/transit/index.html' },
};

const BY_CODE = new Map(AIRPORTS.map((a) => [a.iata, a]));

export const findAirport = (code: string): AirportProfile | null => BY_CODE.get(code.trim().toUpperCase()) ?? null;

/** Deliberately cautious values for any airport that is not curated. */
export function genericProfile(code: string): AirportProfile {
    const iata = code.trim().toUpperCase();
    return {
        iata, name: `${iata} (generic estimate)`, city: '', country: '',
        terminals: 'Unknown layout: this airport is not in our curated list.',
        mct: { DOM_TO_DOM: 60, DOM_TO_INT: 90, INT_TO_DOM: 105, INT_TO_INT: 90 },
        terminalChangeMinutes: 45,
        hasDomestic: true,
        bagReclaim: { INT_TO_DOM: true, INT_TO_INT: false },
        borderNote: 'Border, customs and baggage rules are unknown for this airport. Check them with your airline.',
        tips: ['Ask your airline for its minimum connection time here.', 'Check the airport website for terminal transfers and transit rules.'],
        generic: true,
    };
}

export const getAirportProfile = (code: string): AirportProfile => findAirport(code) ?? genericProfile(code);
