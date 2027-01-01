-- Travel reminders. Review, back up, then run before deploying. Two new tables; nothing existing changes.
-- CreateTable
CREATE TABLE "ReminderPreference" (
    "userId" TEXT NOT NULL,
    "tripDaysBefore" INTEGER NOT NULL DEFAULT 0,
    "checkInHoursBefore" INTEGER NOT NULL DEFAULT 0,
    "airportHoursBefore" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ReminderPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "TripReminder" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "segmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "flight" TEXT NOT NULL,
    "runAt" TIMESTAMP(3) NOT NULL,
    "departureUtc" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "messageId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TripReminder_status_runAt_idx" ON "TripReminder"("status", "runAt");

-- CreateIndex
CREATE UNIQUE INDEX "TripReminder_tripId_segmentId_kind_key" ON "TripReminder"("tripId", "segmentId", "kind");

-- AddForeignKey
ALTER TABLE "ReminderPreference" ADD CONSTRAINT "ReminderPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripReminder" ADD CONSTRAINT "TripReminder_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "MonitoredTrip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

