'use client';

import { useEffect, useState } from 'react';

// Server and first client render show UTC (identical, so hydration matches);
// the viewer's own clock replaces it right after mount.
const fmt = (iso: string, timeZone?: string, withDate = false) =>
    new Intl.DateTimeFormat('en-GB', {
        timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        ...(withDate ? { weekday: 'short', day: 'numeric', month: 'short' } : {}),
    }).format(new Date(iso));

export default function LocalTime({ iso, withDate = false }: { iso: string | null; withDate?: boolean }) {
    const [local, setLocal] = useState(false);
    useEffect(() => setLocal(true), []);
    if (!iso) return <span>-</span>;
    return <time dateTime={iso}>{local ? fmt(iso, undefined, withDate) : `${fmt(iso, 'UTC', withDate)} UTC`}</time>;
}
