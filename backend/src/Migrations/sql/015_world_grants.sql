CREATE TABLE world_grants (
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  permission ENUM('play') NOT NULL,
  status ENUM('active','revoked') NOT NULL,
  PRIMARY KEY (world_id, user_id, permission),
  FOREIGN KEY (world_id) REFERENCES worlds(world_id),
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
