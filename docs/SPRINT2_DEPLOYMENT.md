# Phase C + Sprint 2: production migration and deployment sequence

**Nothing here has been run against production.** Each step needs approval.

## What was tested
Throwaway Postgres 16 built from the current `main` schema, seeded with users, preferences,
active / completed / cancelled trips, segments, snapshots, checks and alerts. The three SQL
files were applied in order. Result: existing values unchanged; the current production Prisma
client still reads and writes; the new client reads every model; `prisma migrate diff` against
the new schema is empty; no DROP, DELETE, TRUNCATE, RENAME or column type change.
Not tested: drift between `main`'s schema file and the live database (step 1).

## Sequence
1. Read-only drift check (production `DATABASE_URL`, `main` checkout). Expect an empty diff;
   stop if it is not.
   `npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script`
2. Create a Neon restore branch and note its name.
3. Run `docs/phase_c_schema_1_enum.sql` **alone**, outside a transaction.
4. Run `docs/phase_c_schema_2_rest.sql`.
5. Run `docs/sprint2_schema.sql`.
6. Repeat the diff from step 1 against the new schema. Expect empty.
7. Merge PR #22, then the Sprint 2 PR (it contains #22's commits). Vercel deploys on merge to `main`.
8. Check: sign in, open an existing trip, save alert settings, confirm the next 03:00 UTC
   publish-due run succeeds.

SQL must come before the code: the new client selects the new columns. The files are applied by
hand; do not run `prisma migrate deploy` (the migrations folder is incomplete).

## Rollback
Promote the previous Vercel deployment. Leave the new columns: the old code ignores them. Two limits:
- Old code fails when it reads an `AlertEvent` with `SCHEDULE_CHANGE`. If any exist, run (with approval)
  `UPDATE "AlertEvent" SET "eventType" = 'STATUS_UNAVAILABLE' WHERE "eventType" = 'SCHEDULE_CHANGE';`
- Old code knows only the first flight of a trip. Cancel later flights' pending checks first:
  `UPDATE "ScheduledTripCheck" SET status = 'CANCELLED' WHERE "segmentId" IS NOT NULL AND status = 'SCHEDULED';`

## Configuration
No new variable is required. `LOOKUP_CACHE_RETENTION_DAYS` is optional and stays unset (no
automatic deletion). `PAID_CHECKOUT_ENABLED` stays unset.
