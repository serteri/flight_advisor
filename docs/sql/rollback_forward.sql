-- Run after the new build is live again. Restores the paused checks that are still in the
-- future; messageId NULL makes the daily publish-due run publish them again.
UPDATE "ScheduledTripCheck" SET "status" = 'SCHEDULED', "error" = NULL, "messageId" = NULL, "updatedAt" = now()
WHERE "status" = 'CANCELLED' AND "error" = 'ROLLBACK' AND "runAt" > now();
