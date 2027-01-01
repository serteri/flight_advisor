# Cache retention that keeps historical trip times

Proposal only. Nothing has been changed or deleted.

## Problem

AeroDataBox's free plan allows caching for at most 7 days. Trip pages work out
airport-local times from `FlightLookupCache`, so deleting a row blanks the local
times of that trip. The installed airport data has no time zones, so they cannot
be rebuilt from code.

## Proposal

1. Add two nullable fields to `FlightSegment`: `scheduledDepartureLocal` and
   `scheduledArrivalLocal` (wall-clock text such as `2026-10-15T18:15`).
2. Fill them when a segment is verified or its schedule changes.
3. Copy them once into existing segments from the cache, **before** anything is
   deleted. Print what would be written first.
4. Read the fields first and fall back to the cache.
5. Then enable `LOOKUP_CACHE_RETENTION_DAYS=7`.

Only the two times shown to the user are kept, as part of their own trip record.
We read the terms' exception for user records (5.8) as covering this; that is our
interpretation, not confirmed by AeroDataBox.

## Needs approval

A production schema change (additive), the one-off copy, and then the deletion.

Until then the two rows older than 7 days (QF549, TK151) stay, which is longer
than the terms allow.

## Status, 2 January 2027

Steps 1 to 4 are prepared on a branch; nothing is applied to production. Rollout,
each step needing approval:

1. Back up (Neon branch), then run `docs/sql/flight_segment_local_times.sql`.
2. Merge and deploy. Doing this before step 1 breaks every segment query.
3. `npx tsx scripts/backfill-local-schedules.ts`, review the output, then `--apply`.
4. Check that no segment that had local times is listed as unresolved.
5. Only then set `LOOKUP_CACHE_RETENTION_DAYS=7`, which deletes old cache rows.
