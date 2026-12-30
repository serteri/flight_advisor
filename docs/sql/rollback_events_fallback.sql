-- ONLY if rolling back to a build that does not list SCHEDULE_CHANGE in its Prisma enum.
-- Rewrites history rows; not needed with the rollback build in docs/SPRINT2_DEPLOYMENT.md.
UPDATE "AlertEvent" SET "eventType" = 'STATUS_UNAVAILABLE' WHERE "eventType" = 'SCHEDULE_CHANGE';
