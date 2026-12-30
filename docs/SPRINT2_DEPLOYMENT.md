# Phase C + Sprint 2: production migration, deployment and rollback

**No migration or deployment has been run.** Each stage needs approval.

## What was checked against production (read-only, 30 December 2026)
- PostgreSQL 17.12. 11 trips (10 completed, 1 cancelled), none with more than one flight, no
  notification preference rows, no `SCHEDULE_CHANGE` value yet.
- Production matches `main`'s schema everywhere except **`OpsFlight`** (see the last section).
  Nothing in Sprint 2 touches that table.
- Rehearsed on a throwaway PostgreSQL 17 built from production's structure (no production data):
  the three SQL files apply in order, seeded values are unchanged, the current and the new client
  both read the result, and only the `OpsFlight` differences remain.

**Never run `prisma db push` or `prisma migrate deploy` against production.** A push would try to
drop columns from `OpsFlight`; the migrations folder is incomplete. Apply the SQL files by hand.

Use the `DATABASE_URL` from Vercel. In this workspace `.env` holds the live one; the one in
`.env.local` has stale credentials.

## Stage 0: prepare
1. Create a Neon restore branch and note its name and the time.
2. Note the current Vercel production deployment (rollback target if Stage 1 fails).
3. Deploy away from 03:00 UTC (daily publish-due run).

## Stage 1: database (the running code is unaffected)
1. `docs/phase_c_schema_1_enum.sql`, **alone**, outside a transaction.
2. `docs/phase_c_schema_2_rest.sql`
3. `docs/sprint2_schema.sql`
4. Check: `npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script`
   must list `OpsFlight` changes only. Read it, do not run it.

## Stage 2: rollback build
Merge `rollback-compat-schedule-change` into `main` (one enum line, no behaviour change). After Vercel
deploys it, sign in and open a trip, then **record this deployment: it is the rollback target.**
Never deploy it before Stage 1.

## Stage 3: Sprint 2
Merge PR #23 with a **merge commit**. It contains PR #22 and the Stage 2 commit, so do not merge #22
separately; GitHub marks it merged once its commits are on `main`.

Check: sign in; open an existing trip (the "Flights in this trip" card shows); save alert settings;
`/api/guardian/publish-due` succeeds at the next 03:00 UTC; no new errors in Vercel logs.

## Rollback
Stage 1 needs no rollback: the old code ignores the new columns. Do not drop them.

To go back from Stage 3:
1. Run `docs/sql/rollback_before.sql`. The old code treats every check as the trip's first flight, so
   this pauses the checks of later flights.
2. Promote the **Stage 2** deployment. It reads `SCHEDULE_CHANGE` alerts, so no history is rewritten.
   (Promoting anything older also needs `docs/sql/rollback_events_fallback.sql` first.)
3. Tell users with a paused later flight that it is not being checked.

While rolled back:
- Only the first flight of a trip is checked. Trips list and alerts behave as before Sprint 2.
- "Critical cancellation alerts" is ignored: with disruption alerts off, no cancellation email.
- For a trip with a return flight, the old compensation card treats the last flight's destination
  as the final destination. Do not rely on it for such trips.
- The new alert settings for schedule and gate changes are not applied.

Going forward again: promote the Sprint 2 deployment, then run `docs/sql/rollback_forward.sql`.
The next publish-due run republishes the restored checks; trigger that QStash schedule by hand if
a flight departs sooner. Checks whose time passed during the rollback stay cancelled.

Rehearsed: both rollback scripts, and the rollback build's client reading `SCHEDULE_CHANGE` rows.
Not rehearsed: promoting deployments in Vercel.

## Configuration
No new variable is required. `LOOKUP_CACHE_RETENTION_DAYS` stays unset (no automatic deletion).
`PAID_CHECKOUT_ENABLED` stays unset.

## Separate, existing problem: `OpsFlight`
Production has this table in the shape of the unmerged `transfers-ops-phase-1` branch: extra columns,
no `UNKNOWN` status value, `guestName` and `scheduledArrival` required. The deployed code cannot add a
transfer flight there (reproduced on the rehearsal database). The table holds 1 row.
`docs/sql/opsflight_repair.sql` fixes inserts without dropping or changing data. It is optional,
independent of the stages above, and needs its own approval.
