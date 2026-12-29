import type { CabinCode, SeatFlag } from './layouts';

export const CABIN_LABEL: Record<CabinCode, string> = {
    FIRST: 'First', BUSINESS: 'Business', PREMIUM: 'Premium Economy', ECONOMY: 'Economy',
};

export const FLAG_LABEL: Record<SeatFlag, string> = {
    exitRow: 'Exit row / extra legroom', bulkhead: 'Bulkhead', limitedRecline: 'Limited recline',
    missingWindow: 'No window', bassinet: 'Bassinet position', bestSeat: 'Good pick', avoidSeat: 'Think twice',
};

export const SEAT_MAP_NOTE =
    'Unofficial cabin reference maps. Pitch, width, and seat notes are approximate and, unless a source is shown, have not been checked against the airline. Airlines change configurations and swap aircraft—always verify on your airline\'s official seat map before selecting or paying for a seat.';
