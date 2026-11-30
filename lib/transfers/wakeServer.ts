// lib/transfers/wakeServer.ts
//
// QStash wiring of the wake-ups. Publishes only where QStash publishing is
// allowed (Vercel production, or QSTASH_FORCE_LIVE=true).

import { Client } from '@upstash/qstash';
import { appUrl } from '@/lib/config/runtimeEnv';
import { isQStashPublishAllowed } from '@/lib/guardian/qstashPolicy';
import { publishWakes } from '@/lib/transfers/wake';

export async function scheduleWakes(times: Date[], now = new Date()): Promise<void> {
    if (times.length === 0 || !isQStashPublishAllowed()) return;
    const token = process.env.QSTASH_TOKEN;
    if (!token) {
        console.error('[OpsRefresh] QSTASH_TOKEN is not set — flight checks cannot be scheduled');
        return;
    }
    const client = new Client({ token, baseUrl: process.env.QSTASH_URL });
    await publishWakes(async (slot) => {
        const notBefore = Math.floor(slot.getTime() / 1000);
        await client.publishJSON({
            url: appUrl('/api/ops/refresh'),
            body: {},
            notBefore,
            deduplicationId: `ops-refresh-${notBefore}`,
        });
    }, times, now);
}
