CREATE TABLE IF NOT EXISTS jobs (
  job_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  draft_revision INT UNSIGNED NOT NULL,
  type ENUM('image','speech','scene_compile') NOT NULL,
  input LONGTEXT NOT NULL CHECK (JSON_VALID(input)),
  status ENUM('pending','claimed','ready','failed','cancelled') NOT NULL DEFAULT 'pending',
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  lease_until DATETIME(6) NULL,
  claimed_family CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  result LONGTEXT NULL CHECK (JSON_VALID(result)),
  error VARCHAR(500) NULL,
  created_at DATETIME(6) NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  INDEX (user_id, status, created_at),
  INDEX (user_id, created_at),
  FOREIGN KEY (world_id, draft_id) REFERENCES drafts(world_id, draft_id),
  FOREIGN KEY (draft_id, user_id) REFERENCES drafts(draft_id, created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS job_requests (
  user_id INT UNSIGNED NOT NULL,
  family CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  idempotency_key VARBINARY(255) NOT NULL,
  request_hash BINARY(32) NOT NULL,
  response LONGTEXT NOT NULL CHECK (JSON_VALID(response)),
  created_at DATETIME NOT NULL,
  PRIMARY KEY (user_id, family, idempotency_key),
  INDEX (user_id, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

ALTER TABLE world_assets MODIFY created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6);
