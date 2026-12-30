# Maintenance task: repair the production `OpsFlight` table

**Status: prepared, not executed. Needs its own approval.** It is not part of Sprint 3 and
does not depend on it.

## Problem
Production has `OpsFlight` in the shape of the unmerged `transfers-ops-phase-1` branch: extra
columns, no `UNKNOWN` value in `OpsFlightStatus`, and `guestName` and `scheduledArrival`
required. The deployed code cannot add a transfer flight there (reproduced on a rehearsal
database during Sprint 2). The table held 1 row at the Sprint 2 rollout.

## Change
`docs/sql/opsflight_repair.sql`: adds one enum value, drops two `NOT NULL` constraints and sets a
default. No column is dropped and no row is changed.

## Steps
1. Create a Neon recovery branch and record its name and the time.
2. Read only: record the row count and the current column definitions.
   `SELECT count(*) FROM "OpsFlight";`
   `SELECT column_name, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'OpsFlight' ORDER BY ordinal_position;`
3. Run the `ALTER TYPE` statement on its own, outside a transaction.
4. Run the `ALTER TABLE` statement.
5. Repeat step 2: same row count; `guestName` and `scheduledArrival` nullable; default `UNKNOWN`.
6. Check that the transfers board loads. Adding a flight calls the flight-data provider and uses
   quota, so agree that one check before doing it.

## Rollback
The change only loosens constraints, so the current code and the older build both work with it.
An enum value cannot be removed in PostgreSQL; leaving it is harmless. The constraints can be set
again with `ALTER COLUMN ... SET NOT NULL` while no row has a null in those columns.

## Not in scope
The extra columns stay. Do not run `prisma db push` or `prisma migrate deploy` on production:
a push would try to drop them.
