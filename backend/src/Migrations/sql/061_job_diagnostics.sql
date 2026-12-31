CREATE TABLE IF NOT EXISTS job_diagnostics (
  job_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  status ENUM('pending','claimed','ready','unavailable') NOT NULL DEFAULT 'pending',
  expires_at DATETIME(6) NOT NULL,
  family CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  lease_token CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  lease_until DATETIME(6) NULL,
  total_bytes INT UNSIGNED NULL,
  sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  received_bytes INT UNSIGNED NOT NULL DEFAULT 0,
  INDEX (expires_at),
  FOREIGN KEY (job_id) REFERENCES jobs(job_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS job_diagnostic_chunks (
  job_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  byte_offset INT UNSIGNED NOT NULL,
  bytes MEDIUMBLOB NOT NULL,
  PRIMARY KEY (job_id, byte_offset),
  FOREIGN KEY (job_id) REFERENCES job_diagnostics(job_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
