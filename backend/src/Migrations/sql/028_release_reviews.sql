CREATE TABLE IF NOT EXISTS release_reviews (
  review_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  validation_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  package_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  summary TEXT NOT NULL,
  status ENUM('pending','published','invalid') NOT NULL DEFAULT 'pending',
  created_by INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  FOREIGN KEY (draft_id, created_by) REFERENCES drafts(draft_id, created_by),
  FOREIGN KEY (world_id, draft_id) REFERENCES drafts(world_id, draft_id),
  FOREIGN KEY (package_id) REFERENCES preview_packages(package_id),
  FOREIGN KEY (world_id, published_release_id) REFERENCES world_releases(world_id, release_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS release_requests (
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  idempotency_key VARBINARY(255) NOT NULL,
  request_hash BINARY(32) NOT NULL,
  response JSON NOT NULL,
  PRIMARY KEY (user_id, world_id, idempotency_key),
  FOREIGN KEY (world_id, user_id) REFERENCES worlds(world_id, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

ALTER TABLE audit_log ADD reason TEXT NULL;
