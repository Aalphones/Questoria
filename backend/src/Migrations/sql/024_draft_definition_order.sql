-- Die erste Variante ist der Fallback des Loaders. MySQL JSON sortiert Objektschlüssel um.
ALTER TABLE draft_objects
  MODIFY definition LONGTEXT NOT NULL,
  ADD CONSTRAINT chk_draft_definition CHECK (JSON_VALID(definition));
