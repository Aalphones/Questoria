SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'world_assets' AND column_name = 'shared'
), 'DO 0', 'ALTER TABLE world_assets ADD shared TINYINT(1) NOT NULL DEFAULT 0');
PREPARE shared_media_change FROM @ddl;
EXECUTE shared_media_change;
DEALLOCATE PREPARE shared_media_change;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'asset_uploads' AND column_name = 'job_id'
), 'DO 0', 'ALTER TABLE asset_uploads
  MODIFY draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD job_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD CONSTRAINT asset_uploads_world_fk FOREIGN KEY (world_id) REFERENCES worlds(world_id),
  ADD CONSTRAINT asset_uploads_user_fk FOREIGN KEY (user_id) REFERENCES users(id),
  ADD CONSTRAINT asset_uploads_job_fk FOREIGN KEY (job_id) REFERENCES jobs(job_id)');
PREPARE shared_media_change FROM @ddl;
EXECUTE shared_media_change;
DEALLOCATE PREPARE shared_media_change;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.table_constraints
  WHERE constraint_schema = DATABASE() AND table_name = 'jobs' AND constraint_name = 'jobs_world_fk'
), 'DO 0', 'ALTER TABLE jobs ADD CONSTRAINT jobs_world_fk FOREIGN KEY (world_id) REFERENCES worlds(world_id)');
PREPARE shared_media_change FROM @ddl;
EXECUTE shared_media_change;
DEALLOCATE PREPARE shared_media_change;
