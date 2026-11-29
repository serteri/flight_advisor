// lib/guardian/airportFields.ts
//
// Gate / terminal comparison between two verified observations.
//   null -> 17   = ASSIGNED (information appeared; not a change, no "changed" email)
//   17   -> 22   = CHANGED  (the only case that can notify)
//   17   -> null = NONE     (the provider simply stopped reporting it; the old value is kept elsewhere)

export type AirportFieldChange = 'CHANGED' | 'ASSIGNED' | 'NONE';

const clean = (value: string | null | undefined): string | null => {
    const text = typeof value === 'string' ? value.trim().toUpperCase() : '';
    return text ? text : null;
};

export function compareAirportField(previous: string | null | undefined, current: string | null | undefined): AirportFieldChange {
    const p = clean(previous);
    const c = clean(current);
    if (!c) return 'NONE';
    if (!p) return 'ASSIGNED';
    return p === c ? 'NONE' : 'CHANGED';
}
