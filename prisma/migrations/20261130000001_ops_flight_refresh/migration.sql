-- Transfers module: automatic refresh and operator alerts. Additive only.
ALTER TABLE "OpsFlight" ADD COLUMN "nextCheckAt" TIMESTAMP(3);
ALTER TABLE "OpsFlight" ADD COLUMN "refreshCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OpsFlight" ADD COLUMN "alertedArrival" TIMESTAMP(3);
ALTER TABLE "OpsFlight" ADD COLUMN "alertMessage" TEXT;
ALTER TABLE "OpsFlight" ADD COLUMN "alertAt" TIMESTAMP(3);
ALTER TABLE "OpsFlight" ADD COLUMN "alertPending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "OpsFlight" ADD COLUMN "alertAttempts" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "OpsFlight_nextCheckAt_idx" ON "OpsFlight"("nextCheckAt");
CREATE INDEX "OpsFlight_alertPending_idx" ON "OpsFlight"("alertPending");
