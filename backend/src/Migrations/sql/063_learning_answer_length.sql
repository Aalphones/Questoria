-- Workbench answers may contain a full vector of up to 100 bounded cells.
-- Preserve the actual response instead of silently truncating the old 200 characters.
ALTER TABLE learning_results
  MODIFY COLUMN given VARCHAR(1000) NULL,
  MODIFY COLUMN expected VARCHAR(1000) NULL;
