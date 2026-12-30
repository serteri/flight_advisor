-- Sprint 2 schema. NOT APPLIED. Apply after docs/phase_c_schema_2_rest.sql and
-- before deploying. Additive only: nullable columns and one defaulted flag.
ALTER TABLE "ScheduledTripCheck" ADD COLUMN "segmentId" TEXT;
ALTER TABLE "FlightSegment" ADD COLUMN "monitorState" JSONB;
ALTER TABLE "NotificationPreference" ADD COLUMN "criticalAlerts" BOOLEAN NOT NULL DEFAULT false;
