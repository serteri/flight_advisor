# AeroDataBox on the Basic (free) plan

Checked 1 January 2027. Terms: <https://aerodatabox.com/terms/> (updated 11 October 2026).

## Quota

| | Value | Source |
|---|---|---|
| Monthly units on our key | 600 | `api-units` response headers; dashboard shows 1.67% used |
| Units per flight lookup | 2 | header movement: 5 calls, 10 units |
| Remaining | 590 (about 295 lookups) | last response |
| Rate limit | 1 request a second | pricing page |

The pricing page lists 400 units for Basic. Our key reports 600, and the app
follows the headers, so no setting needs to change. If the allowance drops, set
`AERODATABOX_MONTHLY_QUOTA` to match.

Test budget: EK415 has 5 checks left (10 units). Nine more test trips need at
most 63 lookups (126 units).

## Terms that apply

- **No commercial use** (5.3). Internal testing is not expressly mentioned;
  reading it as allowed is our interpretation.
- **Attribution required** (5.4): visible, names AeroDataBox, working link that
  does not block the referrer.
- **Caching: 7 days** (5.5), with exceptions (5.8) for a user's own records,
  delivered messages and logs.
- **No reselling or redistribution** of the data.

## What the code does

- Public monitoring is closed in production unless `FLIGHT_MONITORING_PUBLIC=true`.
  Testers: `ADMIN_EMAIL` and `INTERNAL_MONITORING_EMAILS`. Existing trips keep running.
- Credit and link in the site footer, the ops board, driver pages and emails.
- Lookup-cache retention is capped at 7 days. Rows belonging to live trips stay
  until the trip ends.

## Needed at deployment

1. Confirm `ADMIN_EMAIL` is the test account, or set `INTERNAL_MONITORING_EMAILS`.
2. Set `LOOKUP_CACHE_RETENTION_DAYS=7`. This deletes cached lookups older than
   7 days at the next daily run. Cleanup stays off until it is set.
3. Optional: `GOOGLE_SITE_VERIFICATION` for the Search Console HTML tag.

## Before opening monitoring to the public

Get a plan that permits commercial use, then set `FLIGHT_MONITORING_PUBLIC=true`
and redeploy.
