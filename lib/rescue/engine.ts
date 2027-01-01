// Deterministic "what do I do right now" playbook for a disrupted passenger.
// Pure: no I/O, no clock, no provider calls. General guidance, not legal advice:
// when a right depends on facts we do not collect (distance, cause, carrier),
// the wording says so instead of promising it.

import { translator, type Translate } from '@/lib/i18n/toolText/translate';
import type { SourceLink } from '@/lib/sources';

export const DISRUPTION_TYPES = ['DELAY_2H', 'DELAY_3H_PLUS', 'OVERNIGHT_DELAY', 'CANCELLED', 'MISSED_CONNECTION', 'DENIED_BOARDING'] as const;
export const JURISDICTIONS = ['EU_UK', 'TURKEY', 'US', 'OTHER'] as const;
export const TICKET_TYPES = ['SINGLE_TICKET', 'SELF_TRANSFER'] as const;

export type DisruptionType = (typeof DISRUPTION_TYPES)[number];
export type Jurisdiction = (typeof JURISDICTIONS)[number];
export type TicketType = (typeof TICKET_TYPES)[number];

export type RescueInput = {
    disruptionType: DisruptionType;
    jurisdiction: Jurisdiction;
    ticketType: TicketType;
    originAirport?: string;
    destinationAirport?: string;
    /** The traveller's local date, YYYY-MM-DD; dates the flight search links. */
    today?: string;
};

/** REQUIRED = the rules oblige it; CONDITIONAL = depends on facts; NOT_GUARANTEED = ask, but no fixed right. */
export type CareStatus = 'REQUIRED' | 'CONDITIONAL' | 'NOT_GUARANTEED';
export type CareItem = { label: string; status: CareStatus; detail: string };
export type ChecklistItem = { id: string; label: string };
export type RescueLink = { id: string; label: string; href: string };
export type RescueCta = { href: '/dashboard/guardian' | '/connections'; label: string; note: string };

export type RescuePlaybook = {
    rights: { regime: string; summary: string; scope: string; items: CareItem[]; sources: SourceLink[] };
    traps: string[];
    script: string;
    checklist: ChecklistItem[];
    links: RescueLink[];
    ctas: RescueCta[];
};

/** Only a clean 3-letter code ever reaches a script or a URL. */
export function sanitizeAirport(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const code = value.trim().toUpperCase();
    return /^[A-Z]{3}$/.test(code) ? code : null;
}

function parseDate(value: unknown): Date | null {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}

const REGIME: Record<Jurisdiction, { regime: string; scope: string; sources: SourceLink[] }> = {
    EU_UK: {
        regime: 'EU261 / UK261',
        sources: [
            { label: 'EU: Your Europe, air passenger rights', href: 'https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm' },
            { label: 'EU: text of Regulation 261/2004', href: 'https://eur-lex.europa.eu/eli/reg/2004/261/oj' },
            { label: 'UK Civil Aviation Authority: delays and cancellations', href: 'https://www.caa.co.uk/air-passengers/travel-problems-and-rights/flight-delays-and-cancellations/' },
        ],
        scope: 'Generally covers flights leaving the EU/EEA, Switzerland or the UK on any airline, and flights arriving there on an EU or UK airline (which one depends on the route). You need a confirmed booking and must have checked in on time.',
    },
    TURKEY: {
        regime: 'SHY-Passenger (Turkey)',
        sources: [{ label: 'SHGM (Turkish Civil Aviation): passenger rights, in Turkish', href: 'https://web.shgm.gov.tr/tr/yolcu-haklari/7005-index' }],
        scope: 'Generally covers flights leaving Turkish airports, and flights into Turkey operated by Turkish airlines. Check the current text published by the Turkish civil aviation authority (SHGM).',
    },
    US: {
        regime: 'US Department of Transportation rules',
        sources: [
            { label: 'US DOT: Fly Rights', href: 'https://www.transportation.gov/airconsumer/fly-rights' },
            { label: 'US DOT: airline customer service commitments', href: 'https://www.transportation.gov/airconsumer/airline-customer-service-dashboard' },
        ],
        scope: 'Covers flights to, from and within the United States. Much of what you get beyond a refund depends on the airline’s own written commitments.',
    },
    OTHER: {
        regime: 'Montreal Convention and the airline’s conditions of carriage',
        sources: [{ label: 'IATA: about the Montreal Convention 1999 (industry body, not a regulator)', href: 'https://www.iata.org/en/programs/passenger/mc99/' }],
        scope: 'The Montreal Convention covers international travel between participating states. Domestic flights follow local law, which may give more or less than this page shows.',
    },
};

function statutoryCare(input: RescueInput, tx: Translate): CareItem[] {
    const { disruptionType: type, ticketType } = input;
    const selfMissed = type === 'MISSED_CONNECTION' && ticketType === 'SELF_TRANSFER';
    const certain = type === 'CANCELLED' || type === 'DENIED_BOARDING' || type === 'OVERNIGHT_DELAY';

    const when: Record<DisruptionType, string> = {
        DELAY_2H: 'Starts at 2 hours only for flights up to 1,500 km; longer flights need 3 or 4 hours.',
        DELAY_3H_PLUS: 'Due from 3 hours for flights up to 3,500 km (and longer flights within the EU); other long-haul flights need 4 hours.',
        OVERNIGHT_DELAY: 'A delay into the next day passes the waiting thresholds.',
        CANCELLED: 'Due while you wait for the replacement flight.',
        MISSED_CONNECTION: selfMissed
            ? 'On separate tickets the airline you missed usually owes nothing. The airline that delayed you may owe care for its own delay.'
            : 'Due if the airline’s delay or cancellation caused the missed connection, not if you were late for reasons of your own.',
        DENIED_BOARDING: 'Due if you were refused against your will despite valid documents and on-time check-in.',
    };
    const status: CareStatus = certain && !(type === 'DENIED_BOARDING' && ticketType === 'SELF_TRANSFER') ? 'REQUIRED' : 'CONDITIONAL';
    const refusal = type === 'DENIED_BOARDING' ? ` ${tx('Not owed if you were refused for documents, health, safety or security reasons.')}` : '';

    return [
        { label: 'Meals and refreshments', status, detail: `${tx('In reasonable proportion to the wait.')} ${tx(when[type])}${refusal}` },
        {
            label: 'Hotel and airport transfer',
            status: type === 'OVERNIGHT_DELAY' ? 'REQUIRED' : 'CONDITIONAL',
            detail: `${tx('Only if you have to stay overnight: accommodation plus transport both ways.')}${selfMissed ? ` ${tx('Do not expect this from the airline whose flight you missed.')}` : ''}`,
        },
        { label: 'Communication', status, detail: 'Two phone calls or emails, or equivalent access.' },
    ];
}

function weakCare(jurisdiction: 'US' | 'OTHER', tx: Translate): CareItem[] {
    const source = jurisdiction === 'US'
        ? 'No federal rule requires it. Many airlines promise it when the cause is within their control; check the airline’s customer service plan or flightrights.gov.'
        : 'No universal rule requires it. It depends on the airline’s conditions of carriage and local law.';
    return [
        { label: 'Meals and refreshments', status: 'NOT_GUARANTEED', detail: `${tx('Ask for a meal voucher.')} ${tx(source)}` },
        { label: 'Hotel and airport transfer', status: 'NOT_GUARANTEED', detail: `${tx('Ask for a room and transport if you are stuck overnight.')} ${tx(source)}` },
        { label: 'Communication and updates', status: 'NOT_GUARANTEED', detail: 'Ask for regular updates and the reason in writing.' },
    ];
}

function rightsFor(input: RescueInput, tx: Translate): RescuePlaybook['rights'] {
    const { jurisdiction, disruptionType: type, ticketType } = input;
    const statutory = jurisdiction === 'EU_UK' || jurisdiction === 'TURKEY';
    const items = statutory ? statutoryCare(input, tx) : weakCare(jurisdiction, tx);
    const mustCarry = type === 'CANCELLED' || type === 'DENIED_BOARDING';

    if (statutory && mustCarry) {
        items.unshift({
            label: 'Rerouting or refund (your choice)',
            status: type === 'DENIED_BOARDING' ? 'CONDITIONAL' : 'REQUIRED',
            detail: 'Either rerouting at the earliest opportunity under comparable conditions, or a refund. Choosing the refund usually ends the airline’s duty to get you there.',
        });
    }
    if (jurisdiction === 'US' && type !== 'DENIED_BOARDING') {
        items.unshift({
            label: 'Refund if you decide not to travel',
            status: type === 'CANCELLED' ? 'REQUIRED' : 'CONDITIONAL',
            detail: type === 'CANCELLED'
                ? 'If the airline cancels and you do not accept an alternative, you are owed a refund.'
                : 'Owed for a significant delay or change (generally 3+ hours domestic, 6+ hours international) if you do not travel.',
        });
    }
    if (jurisdiction === 'US' && type === 'DENIED_BOARDING') {
        items.unshift({
            label: 'Compensation for being bumped',
            status: 'CONDITIONAL',
            detail: 'Federal rules require payment when you are involuntarily bumped from an oversold flight and arrive late enough, with exceptions. Ask for the written statement of your rights.',
        });
    }

    let summary = tx(statutory
        ? 'The airline has duties of care towards you at the airport. Ask for them now; if it will not provide them, buy only what is reasonable and keep every receipt.'
        : 'Be realistic: there is no guaranteed right to meals or a hotel here. Ask politely and specifically, and keep receipts in case the airline or your travel insurance repays you.');
    if (ticketType === 'SELF_TRANSFER') {
        summary += ` ${tx('You are on separate tickets: each airline answers only for its own flight.')}`;
    }
    const { regime, scope, sources } = REGIME[jurisdiction];
    return {
        regime: tx(regime),
        scope: tx(scope),
        sources: sources.map((source) => ({ ...source, label: tx(source.label) })),
        summary,
        items: items.map((item) => ({ ...item, label: tx(item.label), detail: tx(item.detail) })),
    };
}

function trapsFor({ disruptionType: type, jurisdiction, ticketType }: RescueInput): string[] {
    const traps = [
        'Do not accept a refund if you still need to reach your destination — it usually ends the airline’s duty to rebook you.',
        'Do not accept a voucher or miles, or sign a waiver, without reading what you give up. You can ask for time and for the terms in writing.',
        'Do not leave the airport without written proof of what happened and a way to reach the airline.',
    ];
    if (ticketType === 'SELF_TRANSFER') {
        traps.unshift('Self-transfer: do not assume your next airline will rebook you. Contact it before its departure time — a no-show can cancel the rest of that booking.');
    }
    if (type === 'DENIED_BOARDING') {
        traps.push('Do not volunteer to give up your seat unless the offer is worth it: volunteers negotiate their own deal and generally lose compensation for being bumped.');
    }
    if (type === 'MISSED_CONNECTION' && ticketType === 'SINGLE_TICKET') {
        traps.push('Do not buy a new onward ticket before the airline has been asked to rebook you; it may refuse to repay it.');
    } else if (type !== 'DENIED_BOARDING') {
        traps.push('Do not book your own replacement before asking the airline in writing to rebook you; you may not be repaid.');
    }
    if (type === 'DELAY_2H' || type === 'DELAY_3H_PLUS' || type === 'OVERNIGHT_DELAY') {
        traps.push('Do not wander far from the gate: a delayed flight can be brought forward again.');
    }
    if (jurisdiction === 'US' || jurisdiction === 'OTHER') {
        traps.push('Do not assume European-style compensation applies. Check the airline’s written policy and your travel insurance.');
    }
    return traps;
}

const SITUATION: Record<DisruptionType, string> = {
    DELAY_2H: 'my flight is delayed by about two hours',
    DELAY_3H_PLUS: 'my flight is delayed by three hours or more',
    OVERNIGHT_DELAY: 'my flight is delayed until tomorrow',
    CANCELLED: 'my flight has been cancelled',
    MISSED_CONNECTION: 'I have missed my connection',
    DENIED_BOARDING: 'I have been refused boarding',
};

function scriptFor(input: RescueInput, origin: string | null, destination: string | null, tx: Translate): string {
    const { disruptionType: type, jurisdiction, ticketType } = input;
    const route = [origin && tx('from {origin}', { origin }), destination && tx('to {destination}', { destination })].filter(Boolean).join(' ');
    const lines = [
        tx('Hello. {situation}. My booking reference is [BOOKING REFERENCE] and my flight number is [FLIGHT NUMBER]{route}.', {
            situation: tx(SITUATION[type]).replace(/^m/, 'M'),
            route: route ? tx(', travelling {route}', { route }) : '',
        }),
    ];

    if (ticketType === 'SELF_TRANSFER') {
        lines.push(tx('I am travelling on separate tickets. What can you do for me on this booking: a free or reduced-fee change to a later flight, or a missed-connection fare?'));
    } else {
        lines.push(tx('Please rebook me on the earliest comparable flight {target}, including partner or other airlines if that gets me there sooner.', {
            target: destination ? tx('to {destination}', { destination }) : tx('to my final destination'),
        }));
    }
    if (type === 'DENIED_BOARDING') {
        lines.push(tx('I am not volunteering to give up my seat. Please confirm in writing why I was refused boarding.'));
    } else {
        lines.push(tx('Please confirm in writing the reason for the disruption and the new departure time.'));
    }

    if (jurisdiction === 'EU_UK' || jurisdiction === 'TURKEY') {
        const law = jurisdiction === 'EU_UK' ? 'EU261 / UK261' : 'the Turkish SHY-Passenger regulation';
        lines.push(tx('Under {law}, please tell me what care I am entitled to while I wait — meals, refreshments, communication and, if I must stay overnight, a hotel and transport — and arrange it.', { law: tx(law) }));
    } else if (jurisdiction === 'US') {
        lines.push(tx('What does your customer service plan provide here — meal vouchers, a hotel and transport? If I choose not to travel, please explain how I get a refund.'));
    } else {
        lines.push(tx('What do your conditions of carriage provide here — meals, a hotel and transport?'));
    }
    lines.push(tx('Could you note this on my booking and give me your name or a reference number? Thank you.'));
    return lines.join('\n\n');
}

function checklistFor({ disruptionType: type, ticketType }: RescueInput): ChecklistItem[] {
    const items: ChecklistItem[] = [
        { id: 'boarding-pass', label: 'Boarding pass and booking confirmation (screenshot or photo)' },
        { id: 'board-photo', label: 'Photo of the departure board or gate screen showing the time' },
        type === 'DENIED_BOARDING'
            ? { id: 'written-refusal', label: 'Written reason for refusing boarding' }
            : { id: 'written-reason', label: 'Written reason for the delay or cancellation from the airline' },
        { id: 'airline-messages', label: 'Airline emails, texts and app notifications' },
        { id: 'receipts', label: 'Itemised receipts for meals, hotel and taxis' },
        { id: 'actual-times', label: 'Actual departure and arrival times at your final destination' },
    ];
    if (ticketType === 'SELF_TRANSFER') {
        items.push({ id: 'separate-tickets', label: 'Both tickets, plus proof of the cost of any new ticket' });
    } else if (type === 'MISSED_CONNECTION' || type === 'CANCELLED' || type === 'DENIED_BOARDING') {
        items.push({ id: 'new-itinerary', label: 'The new itinerary or refund offer, in writing' });
    }
    return items;
}

function search(base: string, query: string): string {
    return `${base}?${new URLSearchParams({ q: query })}`;
}

function linksFor(origin: string | null, destination: string | null, today: string | undefined, tx: Translate): RescueLink[] {
    const date = parseDate(today);
    const days = date
        ? [0, 1].map((offset) => new Date(date.getTime() + offset * 86_400_000).toISOString().slice(0, 10))
        : [null, null];
    const route = origin && destination && origin !== destination;

    const flights: RescueLink[] = ['today', 'tomorrow'].map((day, i) => {
        const words = route ? `Flights from ${origin} to ${destination}` : origin ? `Flights from ${origin}` : destination ? `Flights to ${destination}` : 'Flights';
        return {
            id: `flights-${day}`,
            label: `${tx(day === 'today' ? 'Flights today' : 'Flights tomorrow')}${route ? `: ${origin} → ${destination}` : ''}`,
            href: search('https://www.google.com/travel/flights', `${words} ${days[i] ? `on ${days[i]}` : day}`),
        };
    });

    return [
        ...flights,
        {
            id: 'hotels',
            label: origin ? tx('Hotels tonight near {origin}', { origin }) : tx('Airport hotels tonight'),
            href: search('https://www.google.com/travel/search', origin ? `hotels near ${origin} airport tonight` : 'airport hotels near me tonight'),
        },
        {
            id: 'airport-info',
            label: origin ? tx('{origin} lounges and terminal info', { origin }) : tx('Lounges and terminal info'),
            href: search('https://www.google.com/search', origin ? `${origin} airport lounge terminal information` : 'airport lounge terminal information near me'),
        },
    ];
}

function ctasFor({ disruptionType, jurisdiction }: RescueInput): RescueCta[] {
    const ctas: RescueCta[] = [];
    if (disruptionType === 'MISSED_CONNECTION') {
        ctas.push({ href: '/connections', label: 'Check your next connection', note: 'See whether a new layover is long enough.' });
    }
    if (jurisdiction === 'EU_UK') {
        ctas.push({ href: '/dashboard/guardian', label: 'After your trip: check for compensation', note: 'Add your flight in FlightAgent to check EU261 / UK261 eligibility. Sign-in required.' });
    } else if (jurisdiction === 'TURKEY') {
        ctas.push({ href: '/dashboard/guardian', label: 'After your trip: check for compensation', note: 'FlightAgent’s check covers EU261 / UK261 only, not SHY-Passenger. Use it if your route also touches the EU or UK. Sign-in required.' });
    }
    return ctas;
}

export function buildPlaybook(input: RescueInput, tx: Translate = translator()): RescuePlaybook {
    if (!DISRUPTION_TYPES.includes(input.disruptionType) || !JURISDICTIONS.includes(input.jurisdiction) || !TICKET_TYPES.includes(input.ticketType)) {
        throw new RangeError('Unknown disruption type, jurisdiction or ticket type');
    }
    const origin = sanitizeAirport(input.originAirport);
    const destination = sanitizeAirport(input.destinationAirport);
    return {
        rights: rightsFor(input, tx),
        traps: trapsFor(input).map((trap) => tx(trap)),
        script: scriptFor(input, origin, destination, tx),
        checklist: checklistFor(input).map((item) => ({ ...item, label: tx(item.label) })),
        links: linksFor(origin, destination, input.today, tx),
        ctas: ctasFor(input).map((cta) => ({ ...cta, label: tx(cta.label), note: tx(cta.note) })),
    };
}
