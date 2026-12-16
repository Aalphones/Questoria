CREATE TABLE world_releases (
  release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  predecessor_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  manifest JSON NOT NULL,
  UNIQUE (world_id, release_id),
  FOREIGN KEY (world_id, created_by) REFERENCES worlds(world_id, owner_id),
  FOREIGN KEY (world_id, predecessor_id) REFERENCES world_releases(world_id, release_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
