-- Jeder Schritt ist auch nach einem Abbruch vor dem Eintrag in schema_migrations wiederholbar.
ALTER TABLE users MODIFY email VARCHAR(255) NULL;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'blocked_at'
), 'DO 0', 'ALTER TABLE users ADD blocked_at DATETIME NULL');
PREPARE account_change FROM @ddl;
EXECUTE account_change;
DEALLOCATE PREPARE account_change;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'sessions_from'
), 'DO 0', 'ALTER TABLE users ADD sessions_from INT UNSIGNED NOT NULL DEFAULT 0');
PREPARE account_change FROM @ddl;
EXECUTE account_change;
DEALLOCATE PREPARE account_change;

CREATE TABLE IF NOT EXISTS login_failures (
  key_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  window_start DATETIME NOT NULL,
  failures INT UNSIGNED NOT NULL,
  INDEX (window_start)
) ENGINE=InnoDB;
