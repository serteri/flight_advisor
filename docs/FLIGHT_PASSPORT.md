# Flight Passport

`/dashboard/passport` (en, tr, de). Signed-in users only; reads their own trips.

## Data

Computed on each page view from `MonitoredTrip`, `FlightSegment` and `TripSnapshot`.
No new tables, no migration, no provider calls, no read of the shared lookup cache.
AeroDataBox terms 5.8(2) allow totals over one owner's retained records, for that owner.

`lib/passport/*.generated.json` comes from `data/airports.csv` (OurAirports, public
domain): `npx tsx scripts/build-passport-data.ts`.

## Rules (`lib/passport/stats.ts`)

| Category | Rule |
|---|---|
| Completed | arrival time (reported, else scheduled) has passed, no cancellation or diversion reported |
| Upcoming | arrival time is still ahead |
| Cancelled | the flight's observed status says cancelled |
| Unverified | email not confirmed, flight not found, never tracked, route or times unknown, diverted |

- Only completed flights count towards totals.
- The same flight number and date, or the same route and departure minute (codeshare), counts once.
- A connection continues a journey within 24 hours; going straight back is a return.
- Distance is always a great-circle estimate. Flight time says whether it is reported or scheduled.
- Delays use only a reported arrival (15+ minutes; 3+ hours). No report is not "on time".

## Accuracy checks

Automated: `tests/passport.test.ts` (categories, duplicates, connections, returns,
delays, unknown airports, year filter, owner-only query).

By hand on the seeded screenshot data: 2025 + 2026 distance (34,338 + 32,774 = 67,112 km)
and time (44 h 24 + 41 h 48 = 86 h 12) match the totals; reported time 27 h 0 is the three
flights with actual times; 210 + 25 minutes late = 3 h 55; 11 flights form 7 journeys;
Singapore and the UAE are connection-only.

## Limitations

1. There is no way to add past flights: history is only what was saved for monitoring.
2. "Completed" is not proof of boarding. Untracked or missed cancellations look completed.
3. Actual times exist only when a scheduled check received them; most flights may show schedule only.
4. Removing a trip removes it from the passport.
5. Codeshares are merged only when both records have the same scheduled departure minute.
6. Airport data is a snapshot in the repository; the map's dots mark airfields, not coastlines.
7. Airlines missing from `lib/airline-names.ts` show their code.
8. Turkish and German text has not been checked by a native speaker.
9. All trips are loaded and computed in one request; fine for personal histories, not paged.
