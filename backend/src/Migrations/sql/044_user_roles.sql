-- Jeder Schritt ist auch nach einem Abbruch vor dem Eintrag in schema_migrations wiederholbar.
SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'disabled_scopes'
), 'DO 0', 'ALTER TABLE users ADD disabled_scopes VARCHAR(1024) NOT NULL DEFAULT ''''');
PREPARE role_change FROM @ddl;
EXECUTE role_change;
DEALLOCATE PREPARE role_change;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'role' AND column_type LIKE '%''autor''%'
), 'DO 0', 'ALTER TABLE users MODIFY role ENUM(''elternteil'',''spieler'',''autor'') NOT NULL DEFAULT ''spieler''');
PREPARE role_change FROM @ddl;
EXECUTE role_change;
DEALLOCATE PREPARE role_change;

-- Nur solange der alte Wert im Spaltentyp steht. Danach gibt es echte Spieler, die Spieler bleiben müssen.
SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'role' AND column_type LIKE '%''elternteil''%'
), 'UPDATE users SET role = ''autor''', 'DO 0');
PREPARE role_change FROM @ddl;
EXECUTE role_change;
DEALLOCATE PREPARE role_change;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'role' AND column_type LIKE '%''elternteil''%'
), 'ALTER TABLE users MODIFY role ENUM(''autor'',''spieler'') NOT NULL DEFAULT ''spieler''', 'DO 0');
PREPARE role_change FROM @ddl;
EXECUTE role_change;
DEALLOCATE PREPARE role_change;
