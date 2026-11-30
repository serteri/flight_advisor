// lib/transfers/display.ts
//
// Presentation helpers shared by the arrivals board and the driver view.
// Times are always shown in the arrival airport's local time.

import type { OpsStatus } from '@/lib/transfers/status';

const safeTimeZone = (timeZone: string | null): string => {
    if (!timeZone) return 'UTC';
    try {
        new Intl.DateTimeFormat('en-GB', { timeZone });
        return timeZone;
    } catch {
        return 'UTC';
    }
};

/** 'YYYY-MM-DD' of an instant at the airport. */
export function localDay(at: Date, timeZone: string | null): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: safeTimeZone(timeZone), year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(at);
}

export function formatTime(at: Date, timeZone: string | null): string {
    const time = new Intl.DateTimeFormat('en-GB', {
        timeZone: safeTimeZone(timeZone), hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(at);
    // Without a known airport zone the label says so, rather than implying local time.
    return safeTimeZone(timeZone) === 'UTC' ? `${time} UTC` : time;
}

export function formatDay(at: Date, timeZone: string | null): string {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: safeTimeZone(timeZone), weekday: 'short', day: 'numeric', month: 'short',
    }).format(at);
}

export type DayBucket = 'TODAY' | 'TOMORROW' | 'LATER' | 'PAST';

/** Which board section an arrival belongs to, judged by the airport's calendar. */
export function dayBucket(arrival: Date, timeZone: string | null, now: Date): DayBucket {
    const day = localDay(arrival, timeZone);
    const today = localDay(now, timeZone);
    const [y, m, d] = today.split('-').map(Number);
    const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    if (day === today) return 'TODAY';
    if (day === tomorrow) return 'TOMORROW';
    return day > tomorrow ? 'LATER' : 'PAST';
}

export function delayLabel(delayMinutes: number | null): string {
    if (delayMinutes === null) return 'No live estimate yet';
    if (delayMinutes === 0) return 'On schedule';
    const abs = Math.abs(delayMinutes);
    const amount = abs >= 60 ? `${Math.floor(abs / 60)} h ${abs % 60} min` : `${abs} min`;
    return delayMinutes > 0 ? `${amount} late` : `${amount} early`;
}

export const STATUS_BADGE: Record<OpsStatus | 'UNKNOWN', { label: string; className: string }> = {
    ON_TIME: { label: 'On time', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
    DELAYED: { label: 'Delayed', className: 'bg-amber-100 text-amber-900 border-amber-300' },
    EARLY: { label: 'Early', className: 'bg-amber-100 text-amber-900 border-amber-300' },
    CANCELLED: { label: 'Cancelled', className: 'bg-red-100 text-red-800 border-red-300' },
    DIVERTED: { label: 'Diverted', className: 'bg-red-100 text-red-800 border-red-300' },
    LANDED: { label: 'Landed', className: 'bg-blue-100 text-blue-800 border-blue-300' },
    UNKNOWN: { label: 'Status unknown', className: 'bg-slate-100 text-slate-700 border-slate-300' },
};
