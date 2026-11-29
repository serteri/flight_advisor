-- Guardian V2 Phase C schema, step 2 of 2: nullable evidence columns + two preference flags.
-- NOT APPLIED. Additive only; no data change, no DROP. Existing rows keep NULL
-- (or true for the two preference flags). Apply BEFORE deploying the Phase C code:
-- Prisma selects every column of these tables, so code that knows the new columns
-- fails all trip / snapshot / preference queries on a database without them.

ALTER TABLE "FlightSegment" ADD COLUMN "originalScheduledDepartureUtc" TIMESTAMP(3);
ALTER TABLE "FlightSegment" ADD COLUMN "originalScheduledArrivalUtc" TIMESTAMP(3);
ALTER TABLE "FlightSegment" ADD COLUMN "actualDepartureUtc" TIMESTAMP(3);
ALTER TABLE "FlightSegment" ADD COLUMN "actualArrivalUtc" TIMESTAMP(3);

ALTER TABLE "TripSnapshot" ADD COLUMN "departureTerminal" TEXT;
ALTER TABLE "TripSnapshot" ADD COLUMN "arrivalTerminal" TEXT;

ALTER TABLE "NotificationPreference" ADD COLUMN "scheduleChangeAlerts" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "NotificationPreference" ADD COLUMN "gateAlerts" BOOLEAN NOT NULL DEFAULT true;
