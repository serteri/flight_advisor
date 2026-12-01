import type { AvoidZone, BestZone, Cabin, SchematicBlock, SectionId } from './types';

// Builders for the two cabin shapes in the dataset. Aircraft-specific wording is
// passed in; the shared wording covers what is true of the position on any type.

function cabin(cabins: Cabin[], cls: Cabin['class']) {
    return cabins.find((c) => c.class === cls);
}

function seats(id: SectionId, label: string, c: Cabin, rows: number, extra: { layout?: string; exit?: boolean } = {}): SchematicBlock {
    return { kind: 'SEATS', id, label, cabin: c.class, layout: extra.layout ?? c.layout, rows, ...(extra.exit ? { exit: true } : {}) };
}

const SERVICE = (label = 'Galley & lavatories'): SchematicBlock => ({ kind: 'SERVICE', label });

const EXIT_TRADEOFF = 'Usually a paid or restricted seat: you must be able and willing to help in an evacuation. Tray and screen are often in the armrest, which narrows the seat.';
const FRONT_TRADEOFF = 'Often sold as a preferred seat, and the galley or boarding door nearby brings light and traffic.';

const lastRow: Omit<AvoidZone, 'area'> = {
    id: 'last-row',
    title: 'Last row ahead of the aft lavatories',
    reason: 'Recline is often limited by the wall behind, the toilet queue stands beside you, and meal choice can run out.',
};

const bulkhead: Omit<AvoidZone, 'area'> = {
    id: 'bulkhead',
    title: 'Front economy bulkhead row',
    reason: 'Fixed armrests hold the tray table and screen, bags cannot stay at your feet for take-off and landing, and bassinet positions are often here.',
};

export type NarrowbodyOptions = {
    cabins: Cabin[];
    windowNote: string;
    exitNote: string;
    /** Wording for two-seat economy blocks; only used when the type has them. */
    pairsNote?: string;
    rearNote?: string;
};

export function narrowbody({ cabins, windowNote, exitNote, pairsNote, rearNote }: NarrowbodyOptions) {
    const economy = cabin(cabins, 'ECONOMY')!;
    const business = cabin(cabins, 'BUSINESS');
    const schematic: SchematicBlock[] = [
        ...(business ? [seats('business', 'Business', business, 2), SERVICE('Divider')] : [SERVICE('Forward galley & lavatory')]),
        seats('eco-front', 'Economy · forward', economy, 5),
        seats('exit', 'Overwing exit rows', economy, 2, { exit: true }),
        seats('eco-rear', 'Economy · rear', economy, 6),
        SERVICE('Aft galley & lavatories'),
    ];

    const couples: BestZone | null = pairsNote
        ? {
            id: 'pairs', title: 'Two-seat window blocks', reason: pairsNote, priorities: ['COUPLES_TWO_SEAT'],
            tradeoff: 'The window passenger has to ask the other to move, and pairs are popular, so choose early.',
            area: { section: 'eco-rear', rows: [0, 1, 2], seats: 'SIDE_PAIRS' },
        }
        : business
            ? {
                id: 'business-pairs', title: 'Business class pairs', reason: `No two-seat blocks in economy; the ${business.layout} business cabin is where a couple gets a pair to themselves.`,
                priorities: ['COUPLES_TWO_SEAT'],
                tradeoff: 'A higher fare. On many short-haul European flights business is the economy seat with the middle one kept free.',
                area: { section: 'business', rows: [0, 1], seats: 'SIDE_PAIRS' },
            }
            : null;

    const bestZones: BestZone[] = [
        {
            id: 'exit-legroom', title: 'Rear overwing exit row', reason: exitNote, priorities: ['EXTRA_LEGROOM'],
            tradeoff: EXIT_TRADEOFF,
            area: { section: 'exit', rows: [-1], seats: 'ALL' },
        },
        {
            id: 'front-exit', title: 'Forward economy rows', reason: 'Near the front door, so you leave early and have the best chance of making a tight connection.',
            priorities: ['FAST_EXIT'], tradeoff: `${FRONT_TRADEOFF} If the airline boards or disembarks by the rear stairs too, the advantage shrinks.`,
            area: { section: 'eco-front', rows: [1, 2], seats: 'ALL' },
        },
        {
            id: 'forward-window', title: 'Window seats ahead of the wing', reason: windowNote, priorities: ['WINDOW_VIEW', 'QUIET_SLEEP'],
            tradeoff: 'You climb over two people (or one) to reach the aisle, and the sidewall can feel cold on long sectors.',
            area: { section: 'eco-front', rows: [3, 4], seats: 'WINDOW' },
        },
        ...(couples ? [couples] : []),
    ];

    const avoidZones: AvoidZone[] = [
        { ...lastRow, area: { section: 'eco-rear', rows: [-1], seats: 'ALL' } },
        { ...bulkhead, area: { section: 'eco-front', rows: [0], seats: 'ALL' } },
        {
            id: 'front-exit-row', title: 'Forward overwing exit row',
            reason: 'Where there are two exit rows together, the front one usually does not recline so the exit behind stays clear.',
            area: { section: 'exit', rows: [0], seats: 'ALL' },
        },
        {
            id: 'rear-aisle', title: 'Aisle seats beside the rear queue',
            reason: rearNote ?? 'People waiting for the aft lavatories lean on seatbacks, and service carts pass your elbow.',
            area: { section: 'eco-rear', rows: [-2], seats: 'AISLE' },
        },
    ];

    return { cabins, schematic, bestZones, avoidZones };
}

export type WidebodyOptions = {
    cabins: Cabin[];
    quietNote: string;
    exitNote: string;
    pairs: { where: 'PREMIUM' | 'ECONOMY' | 'TAIL' | 'UPPER'; note: string; tailLayout?: string; upperLayout?: string };
    middleNote: string;
};

export function widebody({ cabins, quietNote, exitNote, pairs, middleNote }: WidebodyOptions) {
    const economy = cabin(cabins, 'ECONOMY')!;
    const premium = cabin(cabins, 'PREMIUM_ECONOMY');
    const business = cabin(cabins, 'BUSINESS');
    const hasTail = pairs.where === 'TAIL';
    const hasUpper = pairs.where === 'UPPER';
    const schematic: SchematicBlock[] = [
        ...(business ? [seats('business', 'Business', business, 3), SERVICE()] : []),
        ...(premium ? [seats('premium', 'Premium Economy', premium, 2)] : []),
        seats('eco-front', 'Economy · forward', economy, 6),
        SERVICE(),
        seats('exit', 'Door exit row', economy, 1, { exit: true }),
        seats('eco-rear', 'Economy · rear', economy, 6),
        ...(hasTail ? [seats('eco-tail', 'Rear taper (some airlines)', economy, 3, { layout: pairs.tailLayout })] : []),
        SERVICE('Aft galley & lavatories'),
        ...(hasUpper
            ? [SERVICE('Upper deck (some airlines)'), seats('upper', 'Upper deck economy', economy, 4, { layout: pairs.upperLayout })]
            : []),
    ];

    const pairArea = {
        PREMIUM: { section: 'premium', rows: [0, 1], seats: 'SIDE_PAIRS' },
        ECONOMY: { section: 'eco-rear', rows: [1, 2, 3], seats: 'SIDE_PAIRS' },
        TAIL: { section: 'eco-tail', rows: [0, 1], seats: 'SIDE_PAIRS' },
        UPPER: { section: 'upper', rows: [0, 1, 2], seats: 'SIDE_PAIRS' },
    } as const;

    const bestZones: BestZone[] = [
        {
            id: 'exit-legroom', title: 'Door exit row', reason: exitNote, priorities: ['EXTRA_LEGROOM'],
            tradeoff: `${EXIT_TRADEOFF} It is colder by the door, floor space in front must be clear for take-off and landing, and queues can gather there.`,
            area: { section: 'exit', rows: [0], seats: 'ALL' },
        },
        {
            id: 'front-exit', title: 'Forward economy rows', reason: 'Closest economy seats to the usual exit door, so you reach immigration and connections ahead of most of the cabin.',
            priorities: ['FAST_EXIT'], tradeoff: FRONT_TRADEOFF,
            area: { section: 'eco-front', rows: [1, 2], seats: 'ALL' },
        },
        {
            id: 'quiet-window', title: 'Mid-forward economy windows', reason: quietNote, priorities: ['QUIET_SLEEP', 'WINDOW_VIEW'],
            tradeoff: 'You must wake or climb past neighbours to get up, and a window near the wing has a partly blocked view.',
            area: { section: 'eco-front', rows: [3, 4], seats: 'WINDOW' },
        },
        {
            id: 'pairs',
            title: { PREMIUM: 'Premium Economy window pairs', ECONOMY: 'Economy window pairs', TAIL: 'Twin window pairs at the rear taper', UPPER: 'Upper deck window pairs' }[pairs.where],
            reason: pairs.note,
            priorities: ['COUPLES_TWO_SEAT'],
            tradeoff: {
                PREMIUM: 'A higher fare than economy.',
                ECONOMY: 'Popular with couples, so they sell early; the window passenger has to ask the other to move.',
                TAIL: 'Far from the front exit, near lavatories and galley, and often bumpier. Only some airlines have it, so check the seat map.',
                UPPER: 'Only on airlines that put economy upstairs; check the seat map.',
            }[pairs.where],
            area: { ...pairArea[pairs.where], rows: [...pairArea[pairs.where].rows] },
        },
    ];

    const avoidZones: AvoidZone[] = [
        { ...lastRow, area: { section: hasTail ? 'eco-tail' : 'eco-rear', rows: [-1], seats: 'ALL' } },
        { ...bulkhead, area: { section: 'eco-front', rows: [0], seats: 'ALL' } },
        {
            id: 'galley-row', title: 'Row backing onto the mid-cabin galley',
            reason: 'Light, noise and lavatory traffic continue through the night, and recline can be reduced.',
            area: { section: 'eco-front', rows: [-1], seats: 'ALL' },
        },
        { id: 'middle', title: 'Middle seats in the wide blocks', reason: middleNote, area: { section: 'eco-rear', rows: [4, 5], seats: 'MIDDLE' } },
    ];

    return { cabins, schematic, bestZones, avoidZones };
}
