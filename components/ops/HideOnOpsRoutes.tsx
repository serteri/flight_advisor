'use client';

import { usePathname } from 'next/navigation';

// The site-wide footer is consumer copy (compensation guidance, legal disclaimer).
// The ops module (/transfers, /ops, driver links) is its own product surface, so
// the footer is not shown there. Handles the /tr and /de prefixes and the
// internal /en rewrite.
const OPS_PATH = /^\/(?:(?:en|tr|de)\/)?(?:ops|transfers)(?:\/|$)/;

export const isOpsPath = (pathname: string | null | undefined): boolean => OPS_PATH.test(pathname ?? '');

const DRIVER_LINK_PATH = /^\/(?:(?:en|tr|de)\/)?ops\/share\//;

export const isDriverLinkPath = (pathname: string | null | undefined): boolean => DRIVER_LINK_PATH.test(pathname ?? '');

// /confirm-login?token=... carries a one-time sign-in token; /share#<token> is a
// shared itinerary.
const SECRET_URL_PATH = /^\/(?:(?:en|tr|de)\/)?(?:ops\/share\/|share(?:\/|$)|confirm-login(?:\/|$))/;

export const isSecretUrlPath = (pathname: string | null | undefined): boolean => SECRET_URL_PATH.test(pathname ?? '');

/** Keeps analytics and experiments off pages whose URL is a secret. */
export function HideOnSecretUrls({ children }: { children: React.ReactNode }) {
    return isSecretUrlPath(usePathname()) ? null : <>{children}</>;
}

const SHARED_TRIP_PATH = /^\/(?:(?:en|tr|de)\/)?share(?:\/|$)/;

export default function HideOnOpsRoutes({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    // Shared itineraries too: the footer's links would preload other pages (and
    // their third-party images) on a private page.
    return isOpsPath(pathname) || SHARED_TRIP_PATH.test(pathname ?? '') ? null : <>{children}</>;
}
