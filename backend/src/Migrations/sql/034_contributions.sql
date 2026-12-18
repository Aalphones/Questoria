ALTER TABLE drafts DROP FOREIGN KEY drafts_ibfk_1;

ALTER TABLE drafts
  ADD contribution_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
  ADD CONSTRAINT drafts_world_fk FOREIGN KEY (world_id) REFERENCES worlds(world_id),
  ADD CONSTRAINT drafts_creator_fk FOREIGN KEY (created_by) REFERENCES users(id);

ALTER TABLE world_assets DROP FOREIGN KEY world_assets_ibfk_1;

ALTER TABLE world_assets
  ADD contribution_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD INDEX (contribution_id),
  ADD CONSTRAINT world_assets_world_fk FOREIGN KEY (world_id) REFERENCES worlds(world_id),
  ADD CONSTRAINT world_assets_owner_fk FOREIGN KEY (owner_id) REFERENCES users(id);

CREATE TABLE IF NOT EXISTS contributions (
  contribution_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  contributor_id INT UNSIGNED NOT NULL,
  base_release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  status ENUM('draft','submitted','changes_requested','rejected','withdrawn','approved','merged') NOT NULL DEFAULT 'draft',
  allowed_kinds LONGTEXT NOT NULL,
  submitted_revision INT UNSIGNED NULL,
  diff_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  validation_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  summary TEXT NULL,
  story_impact LONGTEXT NULL,
  asset_rights LONGTEXT NULL,
  validation_report LONGTEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (world_id, status),
  INDEX (contributor_id, status),
  FOREIGN KEY (world_id) REFERENCES worlds(world_id),
  FOREIGN KEY (contributor_id) REFERENCES users(id),
  FOREIGN KEY (world_id, base_release_id) REFERENCES world_releases(world_id, release_id),
  FOREIGN KEY (world_id, draft_id) REFERENCES drafts(world_id, draft_id),
  FOREIGN KEY (draft_id, contributor_id) REFERENCES drafts(draft_id, created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
