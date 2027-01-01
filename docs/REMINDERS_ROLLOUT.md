# Travel reminders: rollout, backup and rollback

Needs approval. Nothing here has been run on production.

## Before
1. Neon: create branch `pre-reminders-<date>` from `production` with auto-delete **Never**.
2. Run on the branch and on production and compare; they must match:
   `select (select count(*) from "MonitoredTrip") trips, (select count(*) from "User") users, (select count(*) from "ScheduledTripCheck") checks, to_regclass('public."TripReminder"')::text reminders;`
   `reminders` must be empty (the table does not exist yet).

## Apply
3. Run `docs/sql/travel_reminders.sql` on production inside `BEGIN; ... COMMIT;`. It only adds two tables.
4. Check counts are unchanged and both new tables are empty.
5. Merge and deploy. In this order, old code ignores the new tables while the deploy is running.

## Test on production (internal testers only until `REMINDERS_PUBLIC=true`)
6. As a tester, turn on "leave for the airport" for an upcoming flight departing soon.
7. Expect one row in `TripReminder` with a `messageId`; at its time one email, status `SENT`, and a
   `[Email:reminder] DELIVERED` log line. Check the monitoring rows of the same trip are unchanged.

## Rollback
- Stop the feature: revert the merge and deploy. Queued reminder messages then reach a missing route and are
  dropped by QStash after its retries; nothing is sent.
- Remove the tables only after the revert: `docs/sql/travel_reminders_rollback.sql` (loses reminder settings).
- Full database restore from the recovery branch is a last resort: it discards everything written since.
