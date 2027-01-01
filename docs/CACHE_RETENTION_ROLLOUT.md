# Rollout plan for keeping local flight times (pull request 35)

Nothing here has been run on production. Each numbered stage needs approval.

## Provider terms (read 2 January 2027, terms dated 11 October 2026)

- Cached content: at most 7 days on the free plan (5.5(d)), then delete.
- Exception 5.8 "User records": a record of a specific flight or trip, created for
  its owner, accessible only to the owner and people they choose, may keep the
  content it reasonably needs "for as long as the record is kept". Delete it when
  the owner deletes the record or stops being a user.
- AeroDataBox's pricing FAQ gives a personal trip log with departure and arrival
  times as an example of this exception. <https://aerodatabox.com/pricing/>

**Assessment:** storing these times on the owner's trip is permitted by the text.
It is our reading, not a written confirmation: clause 2.3 ranks plan terms above
the general terms, and the free plan's table says "Standard (7 days)".

Conditions we must keep meeting:

| Condition | How |
|---|---|
| Only what the record needs (5.8(1)) | Times, route and flight identifiers; no raw responses |
| Never a source for other users (5.8(2)) | Segment fields are read only for the owning trip. Per-owner totals are expressly allowed |
| No bulk export (5.8(3)) | Only an owner's own records |
| Deleted with the record or account | Segments cascade from the trip and user |
| Attribution on the free plan (5.4) | Visible AeroDataBox link, referrer not blocked |
| Free plan: no commercial use (5.3) | Monitoring stays internal, payments off |

Question to send through <https://aerodatabox.com/contact> (not sent):
"On the Basic plan, may we keep the scheduled UTC and local departure and arrival
times of a user's own trip under clause 5.8 'User records' for as long as the
user keeps that trip, notwithstanding the plan's 7-day caching term?"

## When

Avoid EK415's checkpoints. After 5 January 2027, 19:20 Brisbane is simplest.

## 1. Backup

- Create a Neon branch `pre-local-times-<date>` from production. Note its name.
- Record counts:

```sql
SELECT count(*) AS segments,
       count("scheduledDepartureUtc") AS with_departure,
       count("scheduledArrivalUtc") AS with_arrival FROM "FlightSegment";
SELECT count(*) AS cache_rows, min("fetchedAt"), max("fetchedAt") FROM "FlightLookupCache";
```

The branch also holds cached content. Delete it (with approval) within 7 days of
finishing.

## 2. Migration

Run `docs/sql/flight_segment_local_times.sql`. Two nullable columns, no rewrite
of existing rows. Check that both exist and the segment count is unchanged.

## 3. Deploy

Merge pull request 35. Never before stage 2.

## 4. Backfill

`npx tsx scripts/backfill-local-schedules.ts`, review every line, then `--apply`.

## 5. Validate

```sql
SELECT id, "airlineCode", "flightNumber", "departureDate" FROM "FlightSegment"
WHERE ("scheduledDepartureUtc" IS NOT NULL AND "scheduledDepartureLocal" IS NULL)
   OR ("scheduledArrivalUtc" IS NOT NULL AND "scheduledArrivalLocal" IS NULL);
```

- Every listed row must be one whose trip page showed no local time before.
- Open a past and an upcoming trip in three languages and compare the times.
- EK415: six checkpoints unchanged; runtime logs free of database errors.

## 6. Enable deletion

Only when stage 5 passes, set `LOOKUP_CACHE_RETENTION_DAYS=7` and redeploy.
This permanently deletes old cache rows.

## Rollback

| Problem at | Action |
|---|---|
| 2 | Run `docs/sql/flight_segment_local_times_rollback.sql` |
| 3 | Redeploy the previous build; the extra columns are harmless |
| 4 | Clear the two new columns; nothing else was written |
| 6 | Unset the variable. Deleted rows return only from the Neon branch; our stored times do not depend on them |
