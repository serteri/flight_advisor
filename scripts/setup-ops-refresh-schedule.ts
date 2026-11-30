// Creates (or updates — fixed scheduleId) the daily QStash sweep that calls
// POST /api/ops/refresh. Individual flight checks are not polled: each one is
// published as its own delayed message (lib/transfers/wake.ts). The sweep runs
// at the same hour as the consumer publish-due run, so the database is not
// woken an extra time.
//
//   npx tsx scripts/setup-ops-refresh-schedule.ts            # prints what it would do
//   VERCEL_ENV=production npx tsx scripts/setup-ops-refresh-schedule.ts --apply
//
// Needs QSTASH_TOKEN, QSTASH_URL and APP_BASE_URL.

import { config as loadEnv } from 'dotenv';
import { Client } from '@upstash/qstash';

loadEnv({ path: '.env.local' });
loadEnv({ path: '.env' });

const SCHEDULE_ID = 'flightagent-ops-refresh';
const CRON = '0 3 * * *'; // 03:00 UTC daily

async function main() {
    const missing = ['QSTASH_TOKEN', 'QSTASH_URL', 'APP_BASE_URL'].filter((k) => !process.env[k]?.trim());
    if (missing.length) {
        console.error(`Missing env vars: ${missing.join(', ')}`);
        process.exit(1);
    }
    const destination = `${process.env.APP_BASE_URL!.trim().replace(/\/+$/, '')}/api/ops/refresh`;
    console.log(`Schedule: ${SCHEDULE_ID}\nCron:     ${CRON} (UTC)\nTarget:   POST ${destination}`);

    if (!process.argv.includes('--apply')) {
        console.log('\nDry run — nothing created. Add --apply (with the production env) to create it.');
        return;
    }
    if (process.env.VERCEL_ENV !== 'production' && process.env.QSTASH_FORCE_LIVE !== 'true') {
        console.error('REFUSED: --apply needs VERCEL_ENV=production (or QSTASH_FORCE_LIVE=true).');
        process.exit(2);
    }
    const client = new Client({ token: process.env.QSTASH_TOKEN!, baseUrl: process.env.QSTASH_URL });
    const res = await client.schedules.create({
        destination, cron: CRON, scheduleId: SCHEDULE_ID, method: 'POST', retries: 3,
        body: JSON.stringify({ sweep: true }), headers: { 'Content-Type': 'application/json' },
    });
    console.log(`\nSchedule ready: ${res.scheduleId}`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
