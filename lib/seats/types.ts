export type Manufacturer = 'Boeing' | 'Airbus' | 'Embraer';
export type BodyType = 'WIDEBODY' | 'NARROWBODY';
export type TypicalRange = 'SHORT_HAUL' | 'SHORT_TO_MEDIUM_HAUL' | 'MEDIUM_TO_LONG_HAUL' | 'LONG_HAUL';
export type CabinClass = 'BUSINESS' | 'PREMIUM_ECONOMY' | 'ECONOMY';
export type Priority = 'EXTRA_LEGROOM' | 'QUIET_SLEEP' | 'COUPLES_TWO_SEAT' | 'FAST_EXIT' | 'WINDOW_VIEW';

export type Cabin = {
    class: CabinClass;
    /** Seats across, blocks separated by aisles, e.g. "3-4-3". */
    layout: string;
    /** Other layouts some airlines fly on this type. */
    otherLayouts?: string[];
    pitchInches: [number, number];
    widthInches: [number, number];
    comfortNote: string;
};

export type SectionId = 'business' | 'premium' | 'upper' | 'eco-front' | 'exit' | 'eco-rear' | 'eco-tail';

/** One drawn block of the representative schematic, nose to tail. */
export type SchematicBlock =
    | {
        kind: 'SEATS';
        id: SectionId;
        label: string;
        cabin: CabinClass;
        layout: string;
        /** Drawing rows only. These are not airline row numbers. */
        rows: number;
        exit?: boolean;
    }
    | { kind: 'SERVICE'; label: string };

/** WINDOW/AISLE/MIDDLE select by position; SIDE_PAIRS selects two-seat blocks beside a window. */
export type SeatSelector = 'ALL' | 'WINDOW' | 'AISLE' | 'MIDDLE' | 'SIDE_PAIRS';

export type ZoneArea = {
    section: SectionId;
    /** Drawing row indexes inside the section; negative counts from the back. */
    rows: number[];
    seats: SeatSelector;
};

export type AvoidZone = { id: string; title: string; reason: string; area: ZoneArea };
export type BestZone = AvoidZone & { priorities: Priority[]; tradeoff: string };

export type Aircraft = {
    slug: string;
    name: string;
    manufacturer: Manufacturer;
    bodyType: BodyType;
    typicalRange: TypicalRange;
    summary: string;
    cabins: Cabin[];
    bestZones: BestZone[];
    avoidZones: AvoidZone[];
    schematic: SchematicBlock[];
    configurationNote: string;
};
