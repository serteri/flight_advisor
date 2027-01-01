// lib/flightData/cacheRetention.ts
//
// Removes old provider responses from FlightLookupCache. The cache is transient
// provider data; trips keep their own segment records and are never touched.
//
// Opt-in: nothing is deleted unless LOOKUP_CACHE_RETENTION_DAYS is set, so
// deploying this code cannot delete production data by itself.

const DAY_MS = 24 * 60 * 60 * 1000;
// The free plan allows caching for at most 7 days (AeroDataBox terms 5.5.4).
export const MAX_RETENTION_DAYS = 7;

// Trips still being monitored keep their cache row: it supplies the airport-local
// times shown on the trip page.
export const LIVE_TRIP_STATUSES = ['PENDING_CONFIRMATION', 'PENDING_VERIFICATION', 'ACTIVE'] as const;

export interface CacheKey {
    flightNumber: string;
    flightDate: string; // YYYY-MM-DD
}

export interface CacheRetentionDeps {
    findOlderThan(cutoff: Date): Promise<Array<CacheKey & { id: string }>>;
    findLiveTripKeys(): Promise<CacheKey[]>;
    deleteRows(ids: string[], cutoff: Date): Promise<number>;
}

export function getCacheRetentionDays(env: Record<string, string | undefined> = process.env): number | null {
    const raw = env.LOOKUP_CACHE_RETENTION_DAYS?.trim();
    if (!raw || !/^\d+$/.test(raw)) return null;
    const days = Number(raw);
    return days >= 1 ? Math.min(days, MAX_RETENTION_DAYS) : null;
}

const keyOf = (k: CacheKey) => `${k.flightNumber.toUpperCase().replace(/\s/g, '')}|${k.flightDate}`;

export async function purgeLookupCache(
    now: Date,
    deps: CacheRetentionDeps,
    env: Record<string, string | undefined> = process.env,
): Promise<{ enabled: boolean; deleted: number }> {
    const days = getCacheRetentionDays(env);
    if (days === null) return { enabled: false, deleted: 0 };

    const cutoff = new Date(now.getTime() - days * DAY_MS);
    const old = await deps.findOlderThan(cutoff);
    if (old.length === 0) return { enabled: true, deleted: 0 };

    const live = new Set((await deps.findLiveTripKeys()).map(keyOf));
    const ids = old.filter((row) => !live.has(keyOf(row))).map((row) => row.id);
    return { enabled: true, deleted: ids.length ? await deps.deleteRows(ids, cutoff) : 0 };
}
