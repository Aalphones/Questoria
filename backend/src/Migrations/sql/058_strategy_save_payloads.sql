-- Große Strategie-Snapshots gehören nicht in den auf 256 KiB begrenzten Stadt-/Profilstand.
-- Aktuelle und unmittelbar vorherige Revision, niemals fremde Profile gemeinsam speichern.
CREATE TABLE strategy_save_payloads (
  profile_id INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  slot ENUM('run','match') NOT NULL,
  payload MEDIUMTEXT NOT NULL,
  sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (profile_id, world_id, revision, slot),
  FOREIGN KEY (profile_id, world_id) REFERENCES savegames_v2(profile_id, world_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
