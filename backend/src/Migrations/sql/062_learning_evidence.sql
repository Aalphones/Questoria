-- Explicit academic evidence is distinct from game/activity telemetry. Old
-- clients send neither field; retain old rows with a truthful legacy marker.
SET @evidence_sql = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
  AND table_name = 'learning_results' AND column_name = 'evidence'), 'DO 0',
  'ALTER TABLE learning_results ADD evidence VARCHAR(8) NOT NULL DEFAULT ''legacy'' CHECK (evidence IN (''answer'',''activity'',''legacy''))');
PREPARE evidence_change FROM @evidence_sql;
EXECUTE evidence_change;
DEALLOCATE PREPARE evidence_change;
SET @help_sql = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
  AND table_name = 'learning_results' AND column_name = 'help'), 'DO 0',
  'ALTER TABLE learning_results ADD help VARCHAR(11) NOT NULL DEFAULT ''none'' CHECK (help IN (''none'',''orientation'',''shown'',''read_aloud''))');
PREPARE help_change FROM @help_sql;
EXECUTE help_change;
DEALLOCATE PREPARE help_change;

SET @game_stage_sql = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
  AND table_name = 'learning_results' AND column_name = 'game_stage'), 'DO 0',
  'ALTER TABLE learning_results ADD game_stage TINYINT UNSIGNED NULL CHECK (game_stage BETWEEN 1 AND 3)');
PREPARE game_stage_change FROM @game_stage_sql;
EXECUTE game_stage_change;
DEALLOCATE PREPARE game_stage_change;

CREATE TABLE IF NOT EXISTS learning_game_rules (
  profile_id INT UNSIGNED NOT NULL PRIMARY KEY,
  rule VARCHAR(4) NOT NULL CHECK (rule IN ('auto', '1', '2', '3')),
  updated_by INT UNSIGNED NOT NULL,
  updated_at DATETIME NOT NULL,
  CONSTRAINT fk_game_rule_profile FOREIGN KEY (profile_id) REFERENCES player_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Persist the matching authoring guidance once, preserving existing guide text.
INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at)
SELECT d.document_id, d.version + 1, d.title, CONCAT(v.body, '

## Unabhängige Spiel- und Lernschwierigkeit

Nur in ausdrücklich dafür eingerichteten V2-Welten: difficulty_levels[].game_stage genau je einmal 1, 2 und 3; die Varianten verändern ausschließlich Spielregeln wie Raster oder Zugbudget. Fachliche Werte kommen weiterhin aus data_pool.stage. set_game_rule(profile_id, rule) setzt die Spielstufe separat oder auto. Änderungen gelten ab dem nächsten Lauf. Eindeutige, bewusst abgegebene Fachantworten zählen, nicht Spielausgang, Zufall, Undo oder Bedienfehler. help_kind orientation beschreibt ausschließlich die Bedienung, hint eine fachliche Hilfe; plane auf Fachstufe 1 auch unabhängige Prüfeinträge ein. Audiofehler und fachlich unterstützte Antworten zählen nicht zur Automatik.
'), 'Getrennte Spiel- und Lernstufen', 'Questoria', 'mcp', UTC_TIMESTAMP()
FROM documents d JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version
WHERE d.kind = 'guide' AND d.slug = 'lernaufgaben' AND v.body NOT LIKE '%set_game_rule%';

UPDATE documents d JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version + 1
SET d.version = v.version, d.updated_at = UTC_TIMESTAMP(6)
WHERE d.kind = 'guide' AND d.slug = 'lernaufgaben' AND v.note = 'Getrennte Spiel- und Lernstufen' AND v.source = 'mcp';
