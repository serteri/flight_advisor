// lib/transfers/refreshServer.ts
//
// Production wiring of the refresh job.

import { appUrl } from '@/lib/config/runtimeEnv';
import { deliverEmail } from '@/lib/email/sender';
import { lookupFlightMovements } from '@/lib/flightData/client';
import { prisma } from '@/lib/prisma';
import { reserveOpsRefresh } from '@/lib/transfers/lookupCap';
import type { RefreshDeps } from '@/lib/transfers/refresh';
import { createRefreshStore } from '@/lib/transfers/refreshStore';
import { createCapStore } from '@/lib/transfers/store';
import { scheduleWakes } from '@/lib/transfers/wakeServer';

const capStore = createCapStore(prisma);

export const refreshDeps: RefreshDeps = {
    store: createRefreshStore(prisma),
    lookup: lookupFlightMovements,
    reserveRefresh: (userId, now) => reserveOpsRefresh(capStore, userId, now),
    sendEmail: (message) => deliverEmail('ops-alert', message),
    url: appUrl,
    scheduleWakes,
};
