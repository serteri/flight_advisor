// lib/sharing/shares.ts
//
// Owner side of read-only itinerary links: create, list, re-time, revoke.
// Server only. The database is passed in.

import { createHash, randomBytes } from 'node:crypto';

export const EXPIRY_CHOICES = ['24h', '7d', '30d', 'trip'] as const;
export type ExpiryChoice = (typeof EXPIRY_CHOICES)[number];
export const MAX_ACTIVE_LINKS = 5;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** "Until after the trip" ends this long after the last scheduled arrival. */
export const TRIP_GRACE_MS = 2 * DAY;
const MAX_LIFETIME_MS = 366 * DAY;

/** 32 random bytes = 256 bits; base64url, 43 characters. */
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const newToken = (): string => randomBytes(32).toString('base64url');
export const isTokenShape = (token: unknown): token is string => typeof token === 'string' && TOKEN_RE.test(token);
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const isExpiryChoice = (value: unknown): value is ExpiryChoice => (EXPIRY_CHOICES as readonly unknown[]).includes(value);

export function expiryDate(choice: ExpiryChoice, arrivals: readonly (Date | null)[], now: Date): Date {
    if (choice === '24h') return new Date(now.getTime() + DAY);
    if (choice === '7d') return new Date(now.getTime() + 7 * DAY);
    if (choice === '30d') return new Date(now.getTime() + 30 * DAY);
    const last = Math.max(...arrivals.map((a) => a?.getTime() ?? 0), 0);
    // Without a confirmed arrival, or for a trip already over, fall back to a week.
    const end = last + TRIP_GRACE_MS > now.getTime() ? last + TRIP_GRACE_MS : now.getTime() + 7 * DAY;
    return new Date(Math.min(end, now.getTime() + MAX_LIFETIME_MS));
}

interface ShareRow { id: string; createdAt: Date; expiresAt: Date }

export interface ShareDb {
    monitoredTrip: { findFirst(args: object): Promise<unknown> };
    tripShare: {
        findMany(args: object): Promise<ShareRow[]>;
        count(args: object): Promise<number>;
        create(args: object): Promise<ShareRow>;
        updateMany(args: object): Promise<{ count: number }>;
    };
}

type Failure = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const notFound: Failure = { ok: false, status: 404, error: 'Not found' };

/** The trip's arrivals if it belongs to this user, else null. */
async function ownTrip(db: ShareDb, tripId: string, userId: string) {
    // Prisma ignores an undefined filter, which would match someone else's trip.
    if (!userId || !tripId) return null;
    return (await db.monitoredTrip.findFirst({
        where: { id: tripId, userId },
        select: { segments: { select: { scheduledArrivalUtc: true } } },
    })) as { segments: { scheduledArrivalUtc: Date | null }[] } | null;
}

const active = (tripId: string, now: Date) => ({ tripId, revokedAt: null, expiresAt: { gt: now } });

export async function listShares(db: ShareDb, tripId: string, userId: string, now: Date = new Date()) {
    if (!(await ownTrip(db, tripId, userId))) return notFound;
    const shares = await db.tripShare.findMany({
        where: active(tripId, now),
        orderBy: { createdAt: 'desc' },
        select: { id: true, createdAt: true, expiresAt: true },
    });
    return { ok: true as const, shares };
}

export async function createShare(db: ShareDb, tripId: string, userId: string, choice: unknown, now: Date = new Date()) {
    const trip = await ownTrip(db, tripId, userId);
    if (!trip) return notFound;
    if (!isExpiryChoice(choice)) return { ok: false, status: 400, error: 'Unknown expiry' } as Failure;
    if (!trip.segments.length) return { ok: false, status: 409, error: 'This trip has no flights to share' } as Failure;
    if ((await db.tripShare.count({ where: active(tripId, now) })) >= MAX_ACTIVE_LINKS) {
        return { ok: false, status: 409, error: 'Too many active links. Revoke one first.' } as Failure;
    }
    const token = newToken();
    const share = await db.tripShare.create({
        data: { tripId, tokenHash: hashToken(token), expiresAt: expiryDate(choice, trip.segments.map((s) => s.scheduledArrivalUtc), now) },
        select: { id: true, createdAt: true, expiresAt: true },
    });
    // The token is returned here once and cannot be read back.
    return { ok: true as const, token, share };
}

export async function setShareExpiry(db: ShareDb, tripId: string, userId: string, shareId: string, choice: unknown, now: Date = new Date()) {
    const trip = await ownTrip(db, tripId, userId);
    if (!trip || !shareId) return notFound;
    if (!isExpiryChoice(choice)) return { ok: false, status: 400, error: 'Unknown expiry' } as Failure;
    const expiresAt = expiryDate(choice, trip.segments.map((s) => s.scheduledArrivalUtc), now);
    // Only a link that still works can be changed: expired and revoked ones stay dead.
    const { count } = await db.tripShare.updateMany({ where: { id: shareId, ...active(tripId, now) }, data: { expiresAt } });
    return count ? { ok: true as const, expiresAt } : notFound;
}

export async function revokeShare(db: ShareDb, tripId: string, userId: string, shareId: string, now: Date = new Date()) {
    if (!(await ownTrip(db, tripId, userId)) || !shareId) return notFound;
    const { count } = await db.tripShare.updateMany({ where: { id: shareId, tripId, revokedAt: null }, data: { revokedAt: now } });
    return count ? { ok: true as const } : notFound;
}
