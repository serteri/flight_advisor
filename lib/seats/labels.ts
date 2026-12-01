import type { BodyType, CabinClass, TypicalRange } from './types';

export const CABIN_LABEL: Record<CabinClass, string> = {
    BUSINESS: 'Business', PREMIUM_ECONOMY: 'Premium Economy', ECONOMY: 'Economy',
};

export const BODY_LABEL: Record<BodyType, string> = { WIDEBODY: 'Widebody (twin aisle)', NARROWBODY: 'Narrowbody (single aisle)' };

export const RANGE_LABEL: Record<TypicalRange, string> = {
    SHORT_HAUL: 'Short haul',
    SHORT_TO_MEDIUM_HAUL: 'Short to medium haul',
    MEDIUM_TO_LONG_HAUL: 'Medium to long haul',
    LONG_HAUL: 'Long haul',
};
