-- Immutable creator-owned, media-free physics component definitions. Explicitly shared versions are discoverable by creators.
CREATE TABLE IF NOT EXISTS physics_components (
  component_id CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  owner_id INT UNSIGNED NOT NULL,
  shared BOOLEAN NOT NULL DEFAULT FALSE,
  name VARCHAR(120) NOT NULL,
  tags TEXT NOT NULL CHECK (JSON_VALID(tags)),
  recipe LONGTEXT NOT NULL CHECK (JSON_VALID(recipe)),
  created_at DATETIME(6) NOT NULL,
  INDEX physics_component_owner (owner_id, component_id),
  INDEX physics_component_shared (shared, component_id),
  CONSTRAINT fk_physics_component_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
