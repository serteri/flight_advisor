-- Guardian V2 Phase C schema, step 1 of 2: new monitoring event type.
-- NOT APPLIED. Run ALONE, outside any transaction (ALTER TYPE ... ADD VALUE),
-- BEFORE step 2 and BEFORE deploying the code that writes SCHEDULE_CHANGE events.
-- Additive only. Re-running fails harmlessly if the value already exists.
ALTER TYPE "MonitoringEventType" ADD VALUE 'SCHEDULE_CHANGE';
