// lib/ops/shareView.ts
//
// The public, login-free driver view. Everything the link may reveal is listed
// here, field by field: nothing is copied from the record by spreading. Not
// exposed: owner/account data, driver name and phone, the record id, the token.

import { randomBytes } from 'node:crypto';
import type { OpsStatus } from '@/lib/ops/status';

/** 24 random bytes = 192 bits; base64url, so 32 URL-safe characters. */
export const SHARE_TOKEN_LENGTH = 32;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

/** A share link stops working this long after the flight is due. */
export const SHARE_LINK_GRACE_MS = 48 * 60 * 60 * 1000;

export const newShareToken = (): string => randomBytes(24).toString('base64url');
export const isShareTokenShape = (token: unknown): token is string => typeof token === 'string' && TOKEN_RE.test(token);

export interface ShareRecord {
    flightNumber: string;
    flightDate: string;
    guestName: string | null;
    pickupNote: string | null;
    origin: string | null;
    destination: string | null;
    scheduledArrival: Date | null;
    estimatedArrival: Date | null;
    status: OpsStatus;
    terminal: string | null;
    gate: string | null;
    delayMinutes: number | null;
    lastCheckedAt: Date | null;
}

export interface ShareView {
    flightNumber: string;
    flightDate: string;
    guestName: string | null;
    pickupNote: string | null;
    origin: string | null;
    destination: string | null;
    scheduledArrival: string | null;
    estimatedArrival: string | null;
    status: OpsStatus;
    terminal: string | null;
    gate: string | null;
    delayMinutes: number | null;
    lastCheckedAt: string | null;
}

export interface ShareStore {
    findByShareToken(token: string): Promise<ShareRecord | null>;
}

export function toShareView(r: ShareRecord): ShareView {
    return {
        flightNumber: r.flightNumber,
        flightDate: r.flightDate,
        guestName: r.guestName,
        pickupNote: r.pickupNote,
        origin: r.origin,
        destination: r.destination,
        scheduledArrival: r.scheduledArrival?.toISOString() ?? null,
        estimatedArrival: r.estimatedArrival?.toISOString() ?? null,
        status: r.status,
        terminal: r.terminal,
        gate: r.gate,
        delayMinutes: r.delayMinutes,
        lastCheckedAt: r.lastCheckedAt?.toISOString() ?? null,
    };
}

export function shareExpiry(r: Pick<ShareRecord, 'flightDate' | 'scheduledArrival' | 'estimatedArrival'>): Date {
    const due = [r.estimatedArrival, r.scheduledArrival]
        .filter((d): d is Date => d !== null)
        .reduce<Date | null>((latest, d) => (latest && latest > d ? latest : d), null)
        // Unverified: end of the flight date (UTC) plus a day for time zones.
        ?? new Date(`${r.flightDate}T23:59:59.999Z`);
    return new Date(due.getTime() + SHARE_LINK_GRACE_MS);
}

/** null for a malformed, unknown or expired token - the three are indistinguishable to the caller. */
export async function getShareView(store: ShareStore, token: unknown, now: Date = new Date()): Promise<ShareView | null> {
    if (!isShareTokenShape(token)) return null;
    const record = await store.findByShareToken(token);
    if (!record) return null;
    if (now.getTime() > shareExpiry(record).getTime()) return null;
    return toShareView(record);
}
