SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'oauth_codes' AND column_name = 'disabled_scopes'
), 'DO 0', 'ALTER TABLE oauth_codes ADD COLUMN disabled_scopes VARCHAR(512) NOT NULL DEFAULT ''''');
PREPARE permission_change FROM @ddl;
EXECUTE permission_change;
DEALLOCATE PREPARE permission_change;
