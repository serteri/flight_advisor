# Flight countdown and travel reminders

## What it does
- Countdown to the next departure on the trip page.
- Email reminders, **all off by default**, set per account (trip page or Alerts & settings):
  trip coming up (3 or 7 days), check-in (24 or 48 hours), leave for the airport (2, 3 or 4 hours).
- A connection gets one "coming up" and one airport reminder; each flight gets a check-in reminder.
- Airport-local times when stored, otherwise UTC and labelled. Emails in en, tr, de.

## How it works
- Stored flight data only. No flight-data provider calls, no new services.
- `TripReminder` holds one row per flight and kind (unique), which prevents duplicates. Sending first moves the
  row from SCHEDULED to SENDING, so two deliveries send one email.
- QStash delivers to `POST /api/guardian/reminders` (signed). The trip is re-checked before sending: a stopped trip,
  cancelled, removed, moved or departed flight, or a setting turned off cancels or re-times the reminder instead.
- The existing daily publish-due run plans and publishes reminders. No new QStash schedule.
- Monitoring checks (`ScheduledTripCheck`) are not touched.

## Rollout (needs approval)
1. Create a Neon backup branch.
2. Run `docs/sql/travel_reminders.sql` (two new tables; nothing existing changes).
3. Merge and deploy.

Rollback: revert the deploy, then `docs/sql/travel_reminders_rollback.sql`.

## Limitations
1. A schedule change is picked up at the next daily run, trip-page visit or delivery. A flight moved much earlier
   could miss a reminder.
2. A reminder whose time passed more than an hour before it was planned is not sent.
3. If the server stops in the middle of sending, that reminder is not retried (never sent twice).
4. Check-in opening times differ by airline; the reminder says so and does not claim the window is open.
5. Reminders follow the scheduled time, not delay estimates.
6. QStash's daily message allowance is shared with monitoring.
7. Turkish and German wording has not been checked by a native speaker.
