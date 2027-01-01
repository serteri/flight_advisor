# Live monitoring test plan (launch blocker B6)

Status: prepared, not started. It needs the inputs below and runs on production
only with the owner's approval.

## Rules
- Publicly scheduled flights, watched as public flights. No booking reference,
  passenger name, ticket price or seat is entered, and nothing is described as a
  passenger's booking.
- A dedicated mailbox the owner controls; never a customer's account.
- Analytics declined in the test browser, so test traffic stays out of GA4.
- No quota upgrade, no database edits, checkout stays off.

## Accounts
The Free plan monitors one flight at a time. Use plus-addresses of the dedicated
mailbox (`name+t01@…` to `name+t10@…`), one flight each, through the home page
form and its confirmation email. This also exercises sign-up and confirmation.

## Flights
Candidates, to be confirmed by the site's own flight lookup on the day. Replace
any that do not operate.

| # | Flight | Why |
|---|---|---|
| 1 | QF1 | Long haul, two segments (segment choice) |
| 2 | BA15 | UK departure (UK261) |
| 3 | LH400 | EU departure (EU261) |
| 4 | TK1980 | Turkey departure |
| 5 | EK415 | Overnight, date change |
| 6 | SQ221 | Overnight into Australia |
| 7 | UA900 | US departure |
| 8 | QF504 | Short domestic (Australia) |
| 9 | AF1680 | Short Europe |
| 10 | NH106 | Date line |

## Quota
About 6 calls per trip (lookup plus 5 checkpoints), at most 8: 60 to 80 calls,
120 to 160 units of the 600 configured. Read the counter before starting and
stop if usage would pass 70%.

## Timing
Add trips by 5 January for departures on 6 to 9 January; each trip closes 48
hours after arrival, so all close by 11 January.

## Per trip, record
1. Confirmation email received and link opens.
2. Checks at departure −24h, −3h, departure, arrival +1h and +4h: each ran
   within 30 minutes of its planned time.
3. Status and times match the airline's public page.
4. At most one email per material change; none without a change.
5. Trip shows completed afterwards, with no next check.

## Pass
All ten confirmed and completed, every check within 30 minutes, no wrong or
duplicate email. A real delay cannot be arranged: if none occurs, say that live
delay alerting was not observed and rely on the automated tests for it.

## Needed from the owner
The dedicated mailbox address, approval to run, and someone to open the ten
confirmation emails (or access to that mailbox).
