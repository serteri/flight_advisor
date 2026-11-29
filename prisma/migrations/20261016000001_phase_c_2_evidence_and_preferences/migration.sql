
ALTER TABLE "FlightSegment" ADD COLUMN "originalScheduledDepartureUtc" TIMESTAMP(3);
ALTER TABLE "FlightSegment" ADD COLUMN "originalScheduledArrivalUtc" TIMESTAMP(3);
ALTER TABLE "FlightSegment" ADD COLUMN "actualDepartureUtc" TIMESTAMP(3);
ALTER TABLE "FlightSegment" ADD COLUMN "actualArrivalUtc" TIMESTAMP(3);

ALTER TABLE "TripSnapshot" ADD COLUMN "departureTerminal" TEXT;
ALTER TABLE "TripSnapshot" ADD COLUMN "arrivalTerminal" TEXT;

ALTER TABLE "NotificationPreference" ADD COLUMN "scheduleChangeAlerts" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "NotificationPreference" ADD COLUMN "gateAlerts" BOOLEAN NOT NULL DEFAULT true;
