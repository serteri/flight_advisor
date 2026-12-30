-- OPTIONAL, separate from Sprint 2. Additive repair of the OpsFlight table: production has
-- the shape of the unmerged transfers branch. Drops no column and changes no row.
-- Run the first statement on its own (outside a transaction), then the second.
ALTER TYPE "OpsFlightStatus" ADD VALUE IF NOT EXISTS 'UNKNOWN';
ALTER TABLE "OpsFlight"
  ALTER COLUMN "guestName" DROP NOT NULL,
  ALTER COLUMN "scheduledArrival" DROP NOT NULL,
  ALTER COLUMN "status" SET DEFAULT 'UNKNOWN';
