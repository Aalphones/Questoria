CREATE TABLE drafts (
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  base_release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  purpose TEXT NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  UNIQUE (world_id, draft_id),
  UNIQUE (draft_id, created_by),
  FOREIGN KEY (world_id, created_by) REFERENCES worlds(world_id, owner_id),
  FOREIGN KEY (world_id, base_release_id) REFERENCES world_releases(world_id, release_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
