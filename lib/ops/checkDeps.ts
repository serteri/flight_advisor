// lib/ops/checkDeps.ts - production wiring of lib/ops/check.ts (no session: used by QStash-signed and refresh routes).
import { deliverEmail } from '@/lib/email/deliver';
import { appUrl } from '@/lib/config/runtimeEnv';
import type { CheckDeps } from '@/lib/ops/check';
import { lookupOpsFlight } from '@/lib/ops/lookup';
import { publishOpsCheckVoid } from '@/lib/ops/publisher';
import { sendOpsSms } from '@/lib/ops/sms';
import { opsLimits, prismaCheckStore } from '@/lib/ops/store';

export const checkDeps: CheckDeps = {
    store: prismaCheckStore,
    limits: opsLimits,
    lookup: (flightNumber, date, arrivalAirport) => lookupOpsFlight(flightNumber, date, arrivalAirport),
    sendEmail: (to, subject, text, html) =>
        // These alerts are not about passenger compensation: no compensation disclaimer.
        deliverEmail('ops-alert', { to, subject, text, html }, { omitLegalFooter: true }),
    sendSms: (to, body) => sendOpsSms(to, body),
    publishCheck: publishOpsCheckVoid,
    shareUrl: (token) => appUrl(`/ops/share/${token}`),
};
