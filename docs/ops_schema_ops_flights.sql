-- Ops module (airport-transfer flight tracking): OpsFlight table.
-- NOT APPLIED. Written to match prisma/schema.prisma (OpsFlight, OpsFlightStatus).
--
-- Additive only: one new enum, one new table, no change to any existing table or
-- row. The User relation is a foreign key on "OpsFlight" - "User" is untouched.
-- Plain CREATE (no IF NOT EXISTS), same convention as docs/phase2_schema_flight_lookup.sql:
-- run once, after checking the table does not exist.
--
-- APPLY BEFORE DEPLOYING the code that serves /ops and /api/ops/flights.
-- Nothing else reads this table, so the consumer app keeps working without it.

CREATE TYPE "OpsFlightStatus" AS ENUM ('ON_TIME', 'DELAYED', 'EARLY', 'CANCELLED', 'DIVERTED', 'LANDED', 'UNKNOWN');

CREATE TABLE "OpsFlight" (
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

CREATE UNIQUE INDEX "OpsFlight_shareToken_key" ON "OpsFlight"("shareToken");
CREATE INDEX "OpsFlight_userId_flightDate_idx" ON "OpsFlight"("userId", "flightDate");
CREATE INDEX "OpsFlight_userId_createdAt_idx" ON "OpsFlight"("userId", "createdAt");

ALTER TABLE "OpsFlight" ADD CONSTRAINT "OpsFlight_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
