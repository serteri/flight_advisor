-- Sprint 3: language for notification emails. Additive and safe to run before or
-- after the deployment (the code treats a missing column as English).
-- Do not run without approval. Rollback is not required: older builds ignore the column.
ALTER TABLE "NotificationPreference" ADD COLUMN IF NOT EXISTS "language" TEXT;
