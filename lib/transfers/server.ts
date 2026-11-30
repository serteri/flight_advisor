// lib/transfers/server.ts
//
// Production wiring of the transfers module.

import { auth } from '@/lib/auth';
import { lookupFlightMovements } from '@/lib/flightData/client';
import { prisma } from '@/lib/prisma';
import { createOpsFlightHandlers, type HandlerDeps } from '@/lib/transfers/handlers';
import { reserveOpsLookup } from '@/lib/transfers/lookupCap';
import { createCapStore, createOpsFlightStore } from '@/lib/transfers/store';
import { scheduleWakes } from '@/lib/transfers/wakeServer';

const capStore = createCapStore(prisma);

// Signed-in accounts only; the magic-link lead session does not open /ops.
export async function getOpsUserId(): Promise<string | null> {
    const session = await auth();
    return session?.user?.id || null;
}

export const transfersDeps: HandlerDeps = {
    getUserId: getOpsUserId,
    store: createOpsFlightStore(prisma),
    lookup: lookupFlightMovements,
    scheduleWakes,
    reserveLookup: (userId, now) => reserveOpsLookup(capStore, userId, now),
};

export const opsFlightHandlers = createOpsFlightHandlers(transfersDeps);
