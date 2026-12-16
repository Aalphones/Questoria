CREATE TABLE savegames_v2 (
  profile_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  episode_id VARCHAR(100) NULL,
  node_id VARCHAR(100) NULL,
  game_state_json JSON NOT NULL,
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (profile_id, world_id),
  FOREIGN KEY (profile_id) REFERENCES player_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (world_id) REFERENCES worlds(world_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
