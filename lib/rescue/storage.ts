// A tiny localStorage store for the rescue page, so a refresh at the gate keeps
// what the traveller chose and ticked. Falls back to memory when storage is
// blocked (private mode) and ignores anything that is not the expected shape.

import { DISRUPTION_TYPES, JURISDICTIONS, TICKET_TYPES, type RescueInput } from './engine';

export const CHECKLIST_KEY = 'flightagent.rescue.v1.checklist';
export const FORM_KEY = 'flightagent.rescue.v1.form';

export type RescueForm = Required<Omit<RescueInput, 'today'>>;

export const DEFAULT_FORM: RescueForm = {
    disruptionType: 'CANCELLED', jurisdiction: 'EU_UK', ticketType: 'SINGLE_TICKET',
    originAirport: '', destinationAirport: '',
};

function parseJson(raw: string | null): unknown {
    try {
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
}

export function parseChecked(raw: string | null): string[] {
    const value = parseJson(raw);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

export function parseForm(raw: string | null): RescueForm {
    const value = (parseJson(raw) ?? {}) as Partial<Record<keyof RescueForm, unknown>>;
    const pick = <T extends string>(candidate: unknown, allowed: readonly T[], fallback: T): T =>
        allowed.includes(candidate as T) ? (candidate as T) : fallback;
    const code = (candidate: unknown) => (typeof candidate === 'string' ? candidate.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() : '');
    return {
        disruptionType: pick(value.disruptionType, DISRUPTION_TYPES, DEFAULT_FORM.disruptionType),
        jurisdiction: pick(value.jurisdiction, JURISDICTIONS, DEFAULT_FORM.jurisdiction),
        ticketType: pick(value.ticketType, TICKET_TYPES, DEFAULT_FORM.ticketType),
        originAirport: code(value.originAirport),
        destinationAirport: code(value.destinationAirport),
    };
}

const memory = new Map<string, string>();
const listeners = new Set<() => void>();

export function readStored(key: string): string | null {
    // Memory first: it only holds values that could not be written to storage.
    const unsaved = memory.get(key);
    if (unsaved !== undefined) return unsaved;
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function writeStored(key: string, value: unknown): void {
    const raw = JSON.stringify(value);
    try {
        window.localStorage.setItem(key, raw);
        memory.delete(key);
    } catch {
        memory.set(key, raw);
    }
    listeners.forEach((notify) => notify());
}

export function subscribeStored(notify: () => void): () => void {
    listeners.add(notify);
    window.addEventListener('storage', notify);
    return () => {
        listeners.delete(notify);
        window.removeEventListener('storage', notify);
    };
}
