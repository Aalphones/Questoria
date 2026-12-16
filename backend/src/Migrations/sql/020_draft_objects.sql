CREATE TABLE draft_objects (
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  kind VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  object_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  definition JSON NOT NULL,
  PRIMARY KEY (draft_id, kind, object_id),
  FOREIGN KEY (world_id, draft_id) REFERENCES drafts(world_id, draft_id),
  FOREIGN KEY (world_id, kind, object_id) REFERENCES world_objects(world_id, kind, object_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
