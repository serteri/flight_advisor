-- Only after the code that reads these columns has been rolled back.
-- Loses the stored local times; once cache rows are deleted they cannot be rebuilt.
ALTER TABLE "FlightSegment" DROP COLUMN IF EXISTS "scheduledDepartureLocal";
ALTER TABLE "FlightSegment" DROP COLUMN IF EXISTS "scheduledArrivalLocal";
