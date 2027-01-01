# Calendar export (.ics)

`GET /api/trips/{tripId}/calendar?segment={segmentId}&lang=en|tr|de`, linked from "Flights in this trip".
Without `segment` it returns every flight of the trip.

- Owner only (`401` signed out, `404` for anyone else). Same sessions as the trip page.
- No provider calls, no new dependency, no database change.
- Start and end are UTC instants, so each calendar shows them in the viewer's time zone.
  Airport local times are added to the description only when they are already stored.
- A flight without both confirmed times, or without a route, is left out. If none qualify: `422`.
- A flight observed as cancelled is marked `CANCELLED`.
- Contains route, flight number, times and airport name. No booking reference, passenger or seat.
- Provider terms (AeroDataBox 5.8(3)): an owner's export of their own records; attribution included.

## Limitations

1. A download is a snapshot. It does not update; there is no subscription feed.
2. Re-importing uses the same event id, which Apple Calendar and Outlook normally update in place;
   Google Calendar's file import may keep the old event or add a second one.
3. Checked against RFC 5545 with ical.js 2.2.1 (15 files: DST changes, overnight, date line, multi-flight).
   Not tried inside any calendar app: Google Calendar needs a signed-in import, Apple Calendar is not
   available here, and the installed Outlook has no account set up.
4. Removing a flight from a trip does not remove it from a calendar already imported.
5. Turkish and German wording has not been checked by a native speaker.
