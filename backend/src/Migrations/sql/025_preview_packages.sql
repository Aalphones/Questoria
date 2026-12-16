CREATE TABLE preview_packages (
  package_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  manifest_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  FOREIGN KEY (draft_id, created_by) REFERENCES drafts(draft_id, created_by)
) ENGINE=InnoDB;
