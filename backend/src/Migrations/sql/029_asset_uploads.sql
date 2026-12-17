CREATE TABLE IF NOT EXISTS asset_uploads (
  upload_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  token_hash CHAR(64) CHARACTER SET ascii NOT NULL UNIQUE,
  user_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role VARCHAR(40) NOT NULL,
  mime VARCHAR(100) NOT NULL,
  bytes INT UNSIGNED NOT NULL,
  sha256 BINARY(32) NULL,
  status ENUM('prepared','received','finalized','rejected') NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (created_at),
  INDEX (user_id, status, expires_at),
  FOREIGN KEY (world_id, draft_id) REFERENCES drafts(world_id, draft_id),
  FOREIGN KEY (draft_id, user_id) REFERENCES drafts(draft_id, created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

ALTER TABLE world_assets
  ADD mime VARCHAR(100) NOT NULL DEFAULT '',
  ADD bytes INT UNSIGNED NOT NULL DEFAULT 0,
  ADD created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD INDEX (owner_id);

UPDATE world_assets SET mime = JSON_UNQUOTE(JSON_EXTRACT(metadata, '$.mime')),
  bytes = JSON_EXTRACT(metadata, '$.size') WHERE JSON_EXTRACT(metadata, '$.size') IS NOT NULL;
