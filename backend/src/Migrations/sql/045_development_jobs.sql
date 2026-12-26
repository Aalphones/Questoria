-- Entwicklungsaufträge in der vorhandenen Warteschlange (ADR-055). Jeder Schritt ist nach einem Abbruch wiederholbar.
-- Ein einziges ALTER, damit claimed_by erst existiert, wenn alle Spalten umgestellt sind.
SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'jobs' AND column_name = 'claimed_by'
), 'DO 0', 'ALTER TABLE jobs
  MODIFY world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  MODIFY draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  MODIFY draft_revision INT UNSIGNED NULL,
  MODIFY type ENUM(''image'',''speech'',''scene_compile'',''plan'',''implement'',''content'',''asset'') NOT NULL,
  MODIFY status ENUM(''pending'',''claimed'',''ready'',''failed'',''cancelled'',''draft'',''review'',''blocked'') NOT NULL DEFAULT ''pending'',
  ADD proposal_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD priority TINYINT UNSIGNED NOT NULL DEFAULT 3,
  ADD claimed_by INT UNSIGNED NULL,
  ADD INDEX development_queue (type, status, priority, created_at),
  ADD FOREIGN KEY (proposal_id) REFERENCES documents(document_id) ON DELETE SET NULL');
PREPARE job_change FROM @ddl;
EXECUTE job_change;
DEALLOCATE PREPARE job_change;

CREATE TABLE IF NOT EXISTS job_dependencies (
  job_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  depends_on CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (job_id, depends_on),
  FOREIGN KEY (job_id) REFERENCES jobs(job_id) ON DELETE CASCADE,
  FOREIGN KEY (depends_on) REFERENCES jobs(job_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- user_id ist leer, wenn der Server selbst handelt, etwa bei einer abgelaufenen Leihe.
CREATE TABLE IF NOT EXISTS job_events (
  event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  job_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id INT UNSIGNED NULL,
  kind VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  note TEXT NULL,
  created_at DATETIME(6) NOT NULL,
  INDEX (job_id, event_id),
  FOREIGN KEY (job_id) REFERENCES jobs(job_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ein Vorschlag ist ein Spielkonzept mit Zustand. Die Übernahme schließt Aufträge abgelehnter Vorschläge aus.
CREATE TABLE IF NOT EXISTS development_proposals (
  document_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  status ENUM('submitted','accepted','rejected') NOT NULL DEFAULT 'submitted',
  priority TINYINT UNSIGNED NOT NULL DEFAULT 3,
  note VARCHAR(500) NULL,
  submitted_at DATETIME NOT NULL,
  decided_at DATETIME NULL,
  decided_by INT UNSIGNED NULL,
  INDEX (status, submitted_at),
  FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
