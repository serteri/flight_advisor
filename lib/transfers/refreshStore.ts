// lib/transfers/refreshStore.ts
//
// Database access of the background refresh job (not tied to a signed-in user).

import type { Prisma, PrismaClient } from '@prisma/client';

const DUE_SELECT = {
    id: true, userId: true, flightNumber: true, flightDate: true, origin: true, destination: true,
    destinationTimeZone: true, scheduledArrival: true, estimatedArrival: true, status: true, terminal: true,
    gate: true, refreshCount: true, nextCheckAt: true, alertedArrival: true,
} satisfies Prisma.OpsFlightSelect;

const ALERT_SELECT = {
    id: true, flightNumber: true, guestName: true, shareToken: true, alertMessage: true, alertAt: true,
    alertAttempts: true, user: { select: { email: true } },
} satisfies Prisma.OpsFlightSelect;

export type DueFlight = Prisma.OpsFlightGetPayload<{ select: typeof DUE_SELECT }>;
export type PendingAlert = Prisma.OpsFlightGetPayload<{ select: typeof ALERT_SELECT }>;

export interface RefreshStore {
    listDue(now: Date, limit: number): Promise<DueFlight[]>;
    /** Takes the check for this run; false when another run already has it. */
    claim(flight: DueFlight, leaseUntil: Date): Promise<boolean>;
    save(id: string, data: Prisma.OpsFlightUpdateManyMutationInput): Promise<void>;
    /** Check times up to `until`, overdue ones included. */
    listCheckTimes(until: Date): Promise<Date[]>;
    listPendingAlerts(limit: number): Promise<PendingAlert[]>;
    claimAlert(alert: PendingAlert): Promise<boolean>;
    /** Marks this alert done, unless a newer one has replaced it meanwhile. */
    finishAlert(alert: PendingAlert): Promise<void>;
}

export function createRefreshStore(db: Pick<PrismaClient, 'opsFlight'>): RefreshStore {
    return {
        listDue: (now, limit) => db.opsFlight.findMany({
            where: { nextCheckAt: { lte: now } }, orderBy: { nextCheckAt: 'asc' }, take: limit, select: DUE_SELECT,
        }),
        claim: async (flight, leaseUntil) => (await db.opsFlight.updateMany({
            where: { id: flight.id, nextCheckAt: flight.nextCheckAt }, data: { nextCheckAt: leaseUntil },
        })).count === 1,
        // updateMany: a flight deleted during the run is not an error.
        save: async (id, data) => { await db.opsFlight.updateMany({ where: { id }, data }); },
        listCheckTimes: async (until) => (await db.opsFlight.findMany({
            where: { nextCheckAt: { lte: until } }, select: { nextCheckAt: true }, distinct: ['nextCheckAt'], take: 500,
        })).flatMap((row) => (row.nextCheckAt ? [row.nextCheckAt] : [])),
        listPendingAlerts: (limit) => db.opsFlight.findMany({
            where: { alertPending: true }, orderBy: { alertAt: 'asc' }, take: limit, select: ALERT_SELECT,
        }),
        claimAlert: async (alert) => (await db.opsFlight.updateMany({
            where: { id: alert.id, alertPending: true, alertAttempts: alert.alertAttempts },
            data: { alertAttempts: { increment: 1 } },
        })).count === 1,
        finishAlert: async (alert) => {
            await db.opsFlight.updateMany({ where: { id: alert.id, alertAt: alert.alertAt }, data: { alertPending: false } });
        },
    };
}
