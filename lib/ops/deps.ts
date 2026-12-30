// lib/ops/deps.ts - the production wiring of lib/ops/api.ts.
import type { OpsDeps } from '@/lib/ops/api';
import { lookupOpsFlight } from '@/lib/ops/lookup';
import { getOpsUserId } from '@/lib/ops/session';
import { opsLimits, prismaOpsStore } from '@/lib/ops/store';
import { publishOpsCheckVoid } from '@/lib/ops/publisher';

export const opsDeps: OpsDeps = {
    getUserId: getOpsUserId,
    store: prismaOpsStore,
    limits: opsLimits,
    lookup: (flightNumber, date, arrivalAirport) => lookupOpsFlight(flightNumber, date, arrivalAirport),
    publishCheck: publishOpsCheckVoid,
};
