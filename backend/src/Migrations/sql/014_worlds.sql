CREATE TABLE worlds (
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  owner_id INT UNSIGNED NOT NULL,
  slug VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  status ENUM('reserved','active','withdrawn') NOT NULL DEFAULT 'reserved',
  visibility ENUM('private') NOT NULL DEFAULT 'private',
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  contribution_policy ENUM('disabled') NOT NULL DEFAULT 'disabled',
  policy_revision INT UNSIGNED NOT NULL DEFAULT 0,
  active_release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  UNIQUE (owner_id, slug),
  UNIQUE (world_id, owner_id),
  FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
