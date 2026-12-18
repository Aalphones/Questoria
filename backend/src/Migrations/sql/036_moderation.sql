ALTER TABLE oauth_codes MODIFY scope VARCHAR(512) NOT NULL;
ALTER TABLE mcp_tokens MODIFY scope VARCHAR(512) NOT NULL;

CREATE TABLE IF NOT EXISTS reports (
  report_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  reporter_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  category ENUM('rights','inappropriate','broken','spam','other') NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  status ENUM('open','actioned','dismissed') NOT NULL DEFAULT 'open',
  created_at DATETIME(6) NOT NULL,
  INDEX (status, created_at),
  INDEX (reporter_id, created_at),
  FOREIGN KEY (reporter_id) REFERENCES users(id),
  FOREIGN KEY (world_id) REFERENCES worlds(world_id),
  FOREIGN KEY (world_id, release_id) REFERENCES world_releases(world_id, release_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS moderation_actions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  operator_id INT UNSIGNED NOT NULL,
  report_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  action ENUM('block_world','unblock_world','block_asset','unblock_asset','dismiss') NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  reason VARCHAR(1000) NOT NULL,
  created_at DATETIME(6) NOT NULL,
  INDEX (world_id, asset_id, id),
  FOREIGN KEY (operator_id) REFERENCES users(id),
  FOREIGN KEY (report_id) REFERENCES reports(report_id),
  FOREIGN KEY (world_id) REFERENCES worlds(world_id),
  FOREIGN KEY (world_id, asset_id) REFERENCES world_assets(world_id, asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS job_quota_lock (
  id TINYINT PRIMARY KEY
) ENGINE=InnoDB;

INSERT IGNORE INTO job_quota_lock (id) VALUES (1);

ALTER TABLE jobs ADD INDEX jobs_created (created_at);
