import type { CabinCode, SeatFlag } from './layouts';

export const CABIN_LABEL: Record<CabinCode, string> = {
    FIRST: 'First', BUSINESS: 'Business', PREMIUM: 'Premium Economy', ECONOMY: 'Economy',
};

export const FLAG_LABEL: Record<SeatFlag, string> = {
    exitRow: 'Exit row / extra legroom', bulkhead: 'Bulkhead', limitedRecline: 'Limited recline',
    missingWindow: 'No window', bassinet: 'Bassinet position', bestSeat: 'Good pick', avoidSeat: 'Think twice',
};

export const SEAT_MAP_NOTE =
    'Unofficial seat maps compiled from AeroLOPA (checked December 2026). Pitch, width and seat advice are approximate. Airlines change layouts and swap aircraft: check the map in your booking before choosing.';
