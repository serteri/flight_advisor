// lib/guardian/airlineActions.ts
//
// Official airline pages a notification may link to. Built ONLY from URLs already
// present in lib/airlineClaimPortals.ts; nothing is invented. Each URL is classified
// by what its address says it is, and labelled as exactly that: a complaint or
// feedback page is never presented as "Manage booking" or "Support". The data holds
// no flight-status URL for any airline.

import { getAirlineClaimPortal } from '@/lib/airlineClaimPortals';
import { alertCopy } from '@/lib/guardian/alertCopy';
import type { AppLocale } from '@/lib/i18n/appLocale';

export interface AirlineActions {
    airlineName: string | null;
    manageBookingUrl: string | null;
    flightStatusUrl: string | null;
    supportUrl: string | null;
    claimUrl: string | null;
    /** The one link to show, best first: manage booking, support, claims/feedback. */
    link: { url: string; label: string } | null;
}

const MANAGE_BOOKING = /managebooking|manage-booking/i;
const CLAIM_PAGE = /complain|complaint|feedback|claim|passenger-right/i;

export function airlineActions(airlineCode: string | null | undefined, providerName?: string | null, locale: AppLocale = 'en'): AirlineActions {
    const portal = getAirlineClaimPortal(airlineCode);
    const none = { manageBookingUrl: null, flightStatusUrl: null, supportUrl: null, claimUrl: null, link: null };
    if (!portal) return { airlineName: providerName?.trim() || null, ...none };

    const { name, url } = portal;
    if (MANAGE_BOOKING.test(url)) {
        return { airlineName: name, ...none, manageBookingUrl: url, link: { url, label: alertCopy(locale).manageBooking(name) } };
    }
    if (CLAIM_PAGE.test(url)) {
        return { airlineName: name, ...none, claimUrl: url, link: { url, label: alertCopy(locale).claimsPage(name) } };
    }
    return { airlineName: name, ...none, supportUrl: url, link: { url, label: alertCopy(locale).contact(name) } };
}
