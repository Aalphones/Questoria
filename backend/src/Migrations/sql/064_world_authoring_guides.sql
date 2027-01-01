-- Private Authoring-Metadaten. Keine Änderungen an Releases, Spielerständen, globalen Leitfäden oder Berechtigungen.
CREATE TABLE IF NOT EXISTS world_authoring_guides (
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  revision INT UNSIGNED NOT NULL,
  FOREIGN KEY (world_id) REFERENCES worlds(world_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS world_authoring_guide_versions (
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  purpose MEDIUMTEXT NOT NULL,
  rules MEDIUMTEXT NOT NULL,
  author_id INT UNSIGNED NULL,
  author_name VARCHAR(50) NOT NULL,
  source ENUM('browser','mcp') NOT NULL,
  created_at DATETIME(6) NOT NULL,
  PRIMARY KEY (world_id, revision),
  FOREIGN KEY (world_id) REFERENCES world_authoring_guides(world_id) ON DELETE CASCADE,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
