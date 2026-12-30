-- Globale, unveränderliche, medienfreie Animationsrezepte. Welt-Releases übernehmen eine Kopie.
CREATE TABLE IF NOT EXISTS motion_recipes (
  motion_id CHAR(39) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  tags TEXT NOT NULL CHECK (JSON_VALID(tags)),
  recipe LONGTEXT NOT NULL CHECK (JSON_VALID(recipe)),
  created_at DATETIME(6) NOT NULL,
  INDEX motion_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
