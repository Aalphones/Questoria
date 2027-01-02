-- Profile-private recordings of the player's internal instrumental mixer.
CREATE TABLE player_music (
  id CHAR(32) NOT NULL PRIMARY KEY,
  profile_id INT UNSIGNED NOT NULL,
  world_id CHAR(32) NOT NULL,
  release_id CHAR(32) NOT NULL,
  title VARCHAR(120) NOT NULL,
  content_hash CHAR(64) NOT NULL,
  audio MEDIUMBLOB NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY own_music_content (profile_id, world_id, release_id, content_hash),
  KEY own_music_recent (profile_id, created_at, id),
  CONSTRAINT fk_player_music_profile FOREIGN KEY (profile_id) REFERENCES player_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
