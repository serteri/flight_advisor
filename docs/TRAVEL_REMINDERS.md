# Flight countdown and travel reminders

## What it does
- **Internal testers only in production** until `REMINDERS_PUBLIC=true`.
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
- The existing daily publish-due run plans and publishes reminders. No new QStash schedule. A trip is also
  re-planned after each monitoring check (which may move a departure), and when its page or settings are used.
- Reminders go out 10 minutes after the nominal time, so the 24h and 3h checks store changes first.
- One still unsent 3 hours after its time is dropped. The same flight and time is sent once per account.
- Monitoring checks (`ScheduledTripCheck`) are not touched.

## Rollout

See `docs/REMINDERS_ROLLOUT.md`.

## Limitations
1. A schedule change is only learned at a monitoring check (24h and 3h before, and at departure), so a
   change announced days ahead does not move the 3 or 7 day reminder, and a flight moved much earlier can be missed.
2. A reminder whose time passed more than an hour before it was planned is not sent.
3. If the server stops in the middle of sending, that reminder is not retried (never sent twice).
4. Check-in opening times differ by airline; the reminder says so and does not claim the window is open.
5. Reminders follow the scheduled time, not delay estimates.
6. QStash's daily message allowance is shared with monitoring.
7. Turkish and German wording has not been checked by a native speaker.
8. If the email provider times out or returns a server error, the reminder is not retried (it may already have
   been accepted), so such a reminder can be missed rather than repeated. Mailjet offers no idempotency key.
9. A reminder already sent is not sent again with the new time if the flight then moves (schedule alerts cover that).
