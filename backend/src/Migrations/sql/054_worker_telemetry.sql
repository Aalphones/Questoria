-- Beobachtung der bestehenden Queue, keine zweite Auftrags- oder Steuerungslogik.
CREATE TABLE IF NOT EXISTS worker_status (
  user_id INT UNSIGNED NOT NULL,
  family CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  snapshot LONGTEXT NOT NULL CHECK (JSON_VALID(snapshot)),
  last_seen DATETIME(6) NOT NULL,
  PRIMARY KEY (user_id, family),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS worker_events (
  event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  family CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  detail LONGTEXT NOT NULL CHECK (JSON_VALID(detail)),
  created_at DATETIME(6) NOT NULL,
  INDEX worker_history (user_id, family, event_id),
  INDEX worker_retention (user_id, created_at),
  FOREIGN KEY (user_id, family) REFERENCES worker_status(user_id, family) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
