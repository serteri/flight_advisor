// scripts/setup-ops-publish-schedule.ts
//
// Creates (or updates in place - fixed scheduleId) the daily QStash schedule that
// calls POST /api/ops/flights/publish-due. Without it, guest flights booked more
// than ~6 days ahead are never checked: QStash cannot delay a message that far.
//
//   npx tsx scripts/setup-ops-publish-schedule.ts            # prints what it would do
//   VERCEL_ENV=production npx tsx scripts/setup-ops-publish-schedule.ts --apply
//
// Needs QSTASH_TOKEN, QSTASH_URL and APP_BASE_URL. Idempotent.

import { config as loadEnv } from 'dotenv';
import { Client } from '@upstash/qstash';

loadEnv({ path: '.env.local' });
loadEnv({ path: '.env' });

export const OPS_PUBLISH_SCHEDULE_ID = 'ops-publish-due-daily';
// 03:40 UTC: off the hour, after the Guardian run, well before European/Asian morning arrivals.
export const OPS_PUBLISH_SCHEDULE_CRON = '40 3 * * *';

async function main() {
    const apply = process.argv.includes('--apply');
    const missing = ['QSTASH_TOKEN', 'QSTASH_URL', 'APP_BASE_URL'].filter((k) => !process.env[k]?.trim());
    if (missing.length) {
        console.error(`Missing env vars: ${missing.join(', ')}`);
        process.exit(1);
    }
    const destination = `${process.env.APP_BASE_URL!.trim().replace(/\/+$/, '')}/api/ops/flights/publish-due`;

    console.log(`Schedule: ${OPS_PUBLISH_SCHEDULE_ID}`);
    console.log(`Cron:     ${OPS_PUBLISH_SCHEDULE_CRON} (UTC)`);
    console.log(`Target:   POST ${destination}`);

    if (!apply) {
        console.log('\nDry run - nothing created. Add --apply (with the production env) to create it.');
        return;
    }
    if (process.env.VERCEL_ENV !== 'production' && process.env.QSTASH_FORCE_LIVE !== 'true') {
        console.error('REFUSED: --apply needs VERCEL_ENV=production (or QSTASH_FORCE_LIVE=true).');
        process.exit(2);
    }

    const client = new Client({ token: process.env.QSTASH_TOKEN!, baseUrl: process.env.QSTASH_URL });
    const res = await client.schedules.create({
        destination,
        cron: OPS_PUBLISH_SCHEDULE_CRON,
        scheduleId: OPS_PUBLISH_SCHEDULE_ID,
        method: 'POST',
        retries: 3,
    });
    console.log(`\nSchedule ready: ${res.scheduleId}`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
