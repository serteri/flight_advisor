'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const HOUR = 3_600_000;
// Reloading queries the database, so it only happens around an arrival.
const LIVE_BEFORE_MS = 5 * HOUR;
const LIVE_AFTER_MS = 2 * HOUR;

/**
 * Re-reads the page's data while it is on screen and one of the given arrivals
 * (epoch ms) is at most 5 hours ahead or 2 hours past.
 */
export function AutoRefresh({ arrivals, seconds = 300 }: { arrivals: number[]; seconds?: number }) {
    const router = useRouter();
    useEffect(() => {
        const refresh = () => {
            const now = Date.now();
            const live = arrivals.some((a) => now >= a - LIVE_BEFORE_MS && now <= a + LIVE_AFTER_MS);
            if (live && document.visibilityState === 'visible') router.refresh();
        };
        const timer = setInterval(refresh, seconds * 1000);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [router, arrivals, seconds]);
    return null;
}
