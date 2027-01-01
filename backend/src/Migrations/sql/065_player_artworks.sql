-- Private personal artwork snapshots, separate from gameplay progress and rewards.
CREATE TABLE player_artworks (
  id CHAR(32) NOT NULL PRIMARY KEY,
  profile_id INT UNSIGNED NOT NULL,
  world_id CHAR(32) NOT NULL,
  release_id CHAR(32) NOT NULL,
  work_id VARCHAR(64) NOT NULL,
  title VARCHAR(120) NOT NULL,
  frame_index TINYINT UNSIGNED NOT NULL,
  frame_count TINYINT UNSIGNED NOT NULL,
  width SMALLINT UNSIGNED NOT NULL,
  height SMALLINT UNSIGNED NOT NULL,
  content_hash CHAR(64) NOT NULL,
  png MEDIUMBLOB NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY own_artwork_content (profile_id, world_id, release_id, work_id, frame_index, content_hash),
  KEY own_artworks_recent (profile_id, created_at, id),
  CONSTRAINT fk_player_artworks_profile FOREIGN KEY (profile_id) REFERENCES player_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
