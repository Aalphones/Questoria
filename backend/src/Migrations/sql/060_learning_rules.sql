CREATE TABLE IF NOT EXISTS learning_rules (
  profile_id INT UNSIGNED NOT NULL,
  objective_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  rule VARCHAR(4) NOT NULL CHECK (rule IN ('auto', '1', '2', '3')),
  updated_by INT UNSIGNED NOT NULL,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (profile_id, objective_id),
  CONSTRAINT fk_rule_profile FOREIGN KEY (profile_id) REFERENCES player_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rule_objective FOREIGN KEY (objective_id) REFERENCES learning_objectives(objective_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Nach einem Abbruch zwischen DDL und Registrierung erneut ausführbar.
SET @stage_sql = IF(EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
  AND table_name = 'learning_results' AND column_name = 'stage'), 'DO 0',
  'ALTER TABLE learning_results ADD stage TINYINT UNSIGNED NOT NULL DEFAULT 2 CHECK (stage BETWEEN 1 AND 3)');
PREPARE stage_change FROM @stage_sql;
EXECUTE stage_change;
DEALLOCATE PREPARE stage_change;

INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at)
SELECT d.document_id, d.version + 1, d.title, CONCAT(v.body, '

## Lernstufen und Hilfen

Lies mit get_learner_profile(profile_id) die Regel und bis zu acht Ergebnisse je Ziel, neueste zuerst. set_learning_rule(profile_id, objective_id, rule) setzt profilweit 1, 2, 3 oder "auto". Änderungen wirken ab dem nächsten Lauf. Das Spiel berücksichtigt je Welt die letzten fünf Ergebnisse derselben Stufe ohne manuelle Vorlesehilfe oder Tonfehler. Vier von fünf auf Anhieb richtig erhöhen die Stufe, höchstens ein direkter Treffer ab drei Ergebnissen senkt sie.

Gib Pool-Einträgen learning_objective und stage (1 leicht, 2 normal als Vorgabe, 3 schwer). Ergänze help_text und optional help_audio_path als Sprachaufnahme. Die Hilfe erscheint auf Stufe 1 sofort, sonst nach einem Fehler. Plane je Stufe genug passende Aufgaben ein.
'), 'Lernstufen und Hilfen', 'Questoria', 'mcp', UTC_TIMESTAMP()
FROM documents d JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version
WHERE d.kind = 'guide' AND d.slug = 'lernaufgaben' AND v.body NOT LIKE '%set_learning_rule%';

UPDATE documents d JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version + 1
SET d.version = v.version, d.updated_at = UTC_TIMESTAMP(6)
WHERE d.kind = 'guide' AND d.slug = 'lernaufgaben' AND v.note = 'Lernstufen und Hilfen' AND v.source = 'mcp';
