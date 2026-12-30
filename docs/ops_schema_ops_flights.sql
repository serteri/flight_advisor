-- Ops module (airport-transfer flight tracking): OpsFlight table, Phases 1 + 2.
-- NOT APPLIED. Matches prisma/schema.prisma (OpsFlight, OpsFlightStatus).
--
-- ONE script, safe to run on a database that has none of it, or only the
-- Phase 1 table: every statement is guarded (IF NOT EXISTS / duplicate_object),
-- so re-running changes nothing. Additive only: no existing table or row is
-- touched; the User relation is a foreign key on "OpsFlight" only.
--
-- APPLY BEFORE DEPLOYING the code that serves /ops, /api/ops/flights and the
-- QStash check endpoint. Nothing else reads this table, so the consumer app keeps
-- working without it.

DO $$ BEGIN
    CREATE TYPE "OpsFlightStatus" AS ENUM ('ON_TIME', 'DELAYED', 'EARLY', 'CANCELLED', 'DIVERTED', 'LANDED', 'UNKNOWN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Phase 1 table
CREATE TABLE IF NOT EXISTS "OpsFlight" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "flightNumber" TEXT NOT NULL,
    "flightDate" TEXT NOT NULL,
    "guestName" TEXT,
    "driverName" TEXT,
    "driverPhone" TEXT,
    "pickupNote" TEXT,
    "origin" TEXT,
    "destination" TEXT,
    "scheduledArrival" TIMESTAMP(3),
    "estimatedArrival" TIMESTAMP(3),
    "status" "OpsFlightStatus" NOT NULL DEFAULT 'UNKNOWN',
    "terminal" TEXT,
    "gate" TEXT,
    "delayMinutes" INTEGER,
    "shareToken" TEXT NOT NULL,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OpsFlight_pkey" PRIMARY KEY ("id")
);

-- Phase 2: scheduled refresh + alerts
ALTER TABLE "OpsFlight" ADD COLUMN IF NOT EXISTS "alertEmail" TEXT;
ALTER TABLE "OpsFlight" ADD COLUMN IF NOT EXISTS "lastAlertStatus" "OpsFlightStatus";
ALTER TABLE "OpsFlight" ADD COLUMN IF NOT EXISTS "lastAlertDelayMinutes" INTEGER;
ALTER TABLE "OpsFlight" ADD COLUMN IF NOT EXISTS "lastAlertedAt" TIMESTAMP(3);
ALTER TABLE "OpsFlight" ADD COLUMN IF NOT EXISTS "nextCheckAt" TIMESTAMP(3);
ALTER TABLE "OpsFlight" ADD COLUMN IF NOT EXISTS "lastManualRefreshAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "OpsFlight_shareToken_key" ON "OpsFlight"("shareToken");
CREATE INDEX IF NOT EXISTS "OpsFlight_userId_flightDate_idx" ON "OpsFlight"("userId", "flightDate");
CREATE INDEX IF NOT EXISTS "OpsFlight_userId_createdAt_idx" ON "OpsFlight"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "OpsFlight_nextCheckAt_idx" ON "OpsFlight"("nextCheckAt");

DO $$ BEGIN
    ALTER TABLE "OpsFlight" ADD CONSTRAINT "OpsFlight_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
