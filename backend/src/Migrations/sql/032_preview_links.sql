CREATE TABLE IF NOT EXISTS preview_links (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  package_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  mission_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  validation LONGTEXT NOT NULL CHECK (JSON_VALID(validation)),
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (user_id, created_at),
  INDEX (expires_at),
  FOREIGN KEY (draft_id, user_id) REFERENCES drafts(draft_id, created_by),
  FOREIGN KEY (package_id) REFERENCES preview_packages(package_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS preview_reports (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  detail VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (token_hash, id),
  FOREIGN KEY (token_hash) REFERENCES preview_links(token_hash) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
