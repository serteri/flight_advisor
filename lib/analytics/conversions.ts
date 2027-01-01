// The funnel events and free-tool use. Sent only after the visitor accepted analytics, with
// no personal data: fixed names and short enumerated parameters only.

import { getStoredConsent } from '@/lib/analytics/consent';

export const CONVERSION_EVENTS = ['flight_lookup', 'trip_added', 'trip_confirmed', 'sign_up', 'pricing_interest', 'tool_used'] as const;
export type ConversionEvent = (typeof CONVERSION_EVENTS)[number];

export interface ConversionParams {
    flight_lookup: { result: 'found' | 'not_found'; source: 'home' | 'dashboard' };
    trip_added: { source: 'home' | 'dashboard' };
    trip_confirmed: Record<string, never>;
    sign_up: Record<string, never>;
    pricing_interest: { action: 'view' | 'upgrade_click' };
    tool_used: { tool: 'connections' | 'rescue' | 'seats' };
}

// Events that happen on the server (sign-up, confirmation) wait in this cookie
// until the next page load, so they pass the same consent check.
export const PENDING_EVENTS_COOKIE = 'fa_events';

type Gtag = (...args: unknown[]) => void;

export function trackConversion<E extends ConversionEvent>(event: E, params?: ConversionParams[E], attempt = 0): void {
    if (typeof window === 'undefined' || getStoredConsent() !== 'granted') return;
    const gtag = (window as unknown as { gtag?: Gtag }).gtag;
    if (gtag) gtag('event', event, params ?? {});
    // gtag is defined after hydration; a mount-time event waits briefly for it.
    else if (attempt < 10) setTimeout(() => trackConversion(event, params, attempt + 1), 300);
}

/** Sends queued server-side events once; keeps them while the choice is open. */
export function flushPendingConversions(): void {
    if (typeof document === 'undefined') return;
    const raw = document.cookie.split('; ').find((c) => c.startsWith(`${PENDING_EVENTS_COOKIE}=`))?.split('=')[1];
    const consent = getStoredConsent();
    if (!raw || consent === null) return;
    document.cookie = `${PENDING_EVENTS_COOKIE}=; Max-Age=0; path=/`;
    for (const name of decodeURIComponent(raw).split('.')) {
        if (name === 'sign_up' || name === 'trip_confirmed') trackConversion(name);
    }
}
