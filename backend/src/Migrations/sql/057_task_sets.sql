CREATE TABLE IF NOT EXISTS task_sets (
  set_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  profile_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  pool_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  version INT UNSIGNED NOT NULL,
  entries LONGTEXT NOT NULL CHECK (JSON_VALID(entries)),
  note TEXT NOT NULL,
  status ENUM('waiting','ready','rejected') NOT NULL,
  problem LONGTEXT NULL CHECK (JSON_VALID(problem)),
  created_by INT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL,
  UNIQUE (profile_id, world_id, pool_id, version),
  INDEX (status, world_id),
  CONSTRAINT fk_task_sets_profile FOREIGN KEY (profile_id) REFERENCES player_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_set_active (
  profile_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  pool_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  set_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  updated_by INT UNSIGNED NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  PRIMARY KEY (profile_id, world_id, pool_id),
  CONSTRAINT fk_task_active_profile FOREIGN KEY (profile_id) REFERENCES player_profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_task_active_set FOREIGN KEY (set_id) REFERENCES task_sets(set_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS task_set_checks (
  set_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  release_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  passed TINYINT(1) NOT NULL,
  problem LONGTEXT NULL CHECK (JSON_VALID(problem)),
  checked_at DATETIME(6) NOT NULL,
  PRIMARY KEY (set_id, release_id),
  CONSTRAINT fk_task_checks_set FOREIGN KEY (set_id) REFERENCES task_sets(set_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
