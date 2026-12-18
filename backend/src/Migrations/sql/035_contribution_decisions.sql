CREATE TABLE IF NOT EXISTS contribution_decisions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  contribution_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  revision INT UNSIGNED NOT NULL,
  diff_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  decision ENUM('approve','request_changes','reject') NOT NULL,
  reason TEXT NOT NULL,
  target_draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  target_revision INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (contribution_id, id),
  INDEX (target_draft_id),
  FOREIGN KEY (contribution_id) REFERENCES contributions(contribution_id),
  FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

ALTER TABLE world_assets ADD world_use TINYINT(1) NOT NULL DEFAULT 0;

ALTER TABLE preview_links DROP FOREIGN KEY preview_links_ibfk_1;

ALTER TABLE preview_links
  ADD CONSTRAINT preview_links_draft_fk FOREIGN KEY (world_id, draft_id) REFERENCES drafts(world_id, draft_id),
  ADD CONSTRAINT preview_links_user_fk FOREIGN KEY (user_id) REFERENCES users(id);
