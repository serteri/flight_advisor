-- CreateEnum
CREATE TYPE "OpsFlightStatus" AS ENUM ('ON_TIME', 'DELAYED', 'EARLY', 'CANCELLED', 'DIVERTED', 'LANDED');

-- CreateTable
CREATE TABLE "OpsFlight" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "flightNumber" TEXT NOT NULL,
    "flightDate" TEXT NOT NULL,
    "guestName" TEXT NOT NULL,
    "driverName" TEXT,
    "driverPhone" TEXT,
    "pickupNote" TEXT,
    "origin" TEXT,
    "destination" TEXT,
    "destinationTimeZone" TEXT,
    "scheduledArrival" TIMESTAMP(3) NOT NULL,
    "estimatedArrival" TIMESTAMP(3),
    "status" "OpsFlightStatus",
    "terminal" TEXT,
    "gate" TEXT,
    "delayMinutes" INTEGER,
    "shareToken" TEXT NOT NULL,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OpsFlight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OpsFlight_shareToken_key" ON "OpsFlight"("shareToken");

-- CreateIndex
CREATE INDEX "OpsFlight_userId_scheduledArrival_idx" ON "OpsFlight"("userId", "scheduledArrival");

-- AddForeignKey
ALTER TABLE "OpsFlight" ADD CONSTRAINT "OpsFlight_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

