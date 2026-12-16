CREATE TABLE world_assets (
  asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  sha256 BINARY(32) NOT NULL,
  roles JSON NOT NULL,
  origin TEXT NOT NULL,
  license TEXT NOT NULL,
  metadata JSON NOT NULL,
  status ENUM('pending','ready','blocked') NOT NULL DEFAULT 'pending',
  UNIQUE (world_id, asset_id),
  FOREIGN KEY (world_id, owner_id) REFERENCES worlds(world_id, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
