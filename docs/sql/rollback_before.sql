-- Run just before promoting the previous build (approval needed). Old code only knows a
-- trip's first flight, so pause the checks of later flights. Re-runnable.
UPDATE "ScheduledTripCheck" SET "status" = 'CANCELLED', "error" = 'ROLLBACK', "updatedAt" = now()
WHERE "status" = 'SCHEDULED' AND "segmentId" IN (
  SELECT s."id" FROM "FlightSegment" s
  WHERE s."segmentOrder" > (SELECT min(f."segmentOrder") FROM "FlightSegment" f WHERE f."tripId" = s."tripId"));
