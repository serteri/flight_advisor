'use client';

import { usePathname } from 'next/navigation';

// The site-wide footer is consumer copy (compensation guidance, legal disclaimer).
// The ops module (/transfers, /ops, driver links) is its own product surface, so
// the footer is not shown there. Handles the /tr and /de prefixes and the
// internal /en rewrite.
const OPS_PATH = /^\/(?:(?:en|tr|de)\/)?(?:ops|transfers)(?:\/|$)/;

export const isOpsPath = (pathname: string | null | undefined): boolean => OPS_PATH.test(pathname ?? '');

export default function HideOnOpsRoutes({ children }: { children: React.ReactNode }) {
    return isOpsPath(usePathname()) ? null : <>{children}</>;
}
