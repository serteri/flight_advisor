// Server side of the pending-events cookie. Never breaks sign-in.

import { cookies } from 'next/headers';
import { PENDING_EVENTS_COOKIE } from '@/lib/analytics/conversions';

export async function queueConversion(event: 'sign_up' | 'trip_confirmed'): Promise<void> {
    try {
        const jar = await cookies();
        const queued = new Set((jar.get(PENDING_EVENTS_COOKIE)?.value ?? '').split('.').filter(Boolean));
        queued.add(event);
        jar.set(PENDING_EVENTS_COOKIE, [...queued].join('.'), { path: '/', maxAge: 3600, sameSite: 'lax' });
    } catch (error) {
        console.warn(`[Analytics] ${event} not queued:`, (error as Error)?.message);
    }
}
