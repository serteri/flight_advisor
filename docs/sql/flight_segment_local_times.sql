-- Additive only. Apply BEFORE deploying the code that reads these columns.
ALTER TABLE "FlightSegment" ADD COLUMN IF NOT EXISTS "scheduledDepartureLocal" TEXT;
ALTER TABLE "FlightSegment" ADD COLUMN IF NOT EXISTS "scheduledArrivalLocal" TEXT;
