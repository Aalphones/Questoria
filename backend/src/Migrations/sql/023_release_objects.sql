CREATE TABLE release_objects (
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  object_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  definition LONGTEXT NOT NULL CHECK (JSON_VALID(definition)),
  PRIMARY KEY (release_id, kind, object_id),
  FOREIGN KEY (world_id, release_id) REFERENCES world_releases(world_id, release_id),
  FOREIGN KEY (world_id, kind, object_id) REFERENCES world_objects(world_id, kind, object_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
