-- Konzepte und Leitfäden (ADR-048). Jeder Schritt ist nach einem Abbruch wiederholbar.
CREATE TABLE IF NOT EXISTS documents (
  document_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  kind ENUM('concept','guide') NOT NULL,
  owner_id INT UNSIGNED NULL,
  slug VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
  title VARCHAR(120) NOT NULL,
  summary VARCHAR(300) NULL,
  version INT UNSIGNED NOT NULL,
  world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  archived_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME(6) NOT NULL,
  INDEX (owner_id, updated_at),
  INDEX (kind, updated_at),
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (world_id) REFERENCES worlds(world_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_versions (
  document_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  version INT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  body MEDIUMTEXT NOT NULL,
  note VARCHAR(500) NOT NULL DEFAULT '',
  author_id INT UNSIGNED NULL,
  author_name VARCHAR(50) NOT NULL,
  approved_by_name VARCHAR(50) NULL,
  source ENUM('browser','mcp') NOT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (document_id, version),
  FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_files (
  file_id VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  document_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name VARCHAR(200) NOT NULL,
  mime VARCHAR(100) NOT NULL,
  bytes INT UNSIGNED NOT NULL,
  sha256 BINARY(32) NULL,
  origin TEXT NULL,
  license TEXT NULL,
  status ENUM('pending','ready') NOT NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE,
  created_at DATETIME NOT NULL,
  INDEX (status, created_at),
  FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guide_proposals (
  proposal_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  document_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  slug VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title VARCHAR(120) NOT NULL,
  summary VARCHAR(300) NULL,
  body MEDIUMTEXT NOT NULL,
  base_version INT UNSIGNED NOT NULL,
  note VARCHAR(500) NOT NULL,
  author_id INT UNSIGNED NULL,
  author_name VARCHAR(50) NOT NULL,
  status ENUM('open','approved','rejected') NOT NULL DEFAULT 'open',
  decided_by_name VARCHAR(50) NULL,
  decided_at DATETIME NULL,
  reason VARCHAR(500) NULL,
  created_at DATETIME NOT NULL,
  INDEX (status, created_at),
  INDEX (author_id, status),
  FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- LONGTEXT statt JSON: MySQL sortiert in JSON-Spalten die Schlüssel um.
CREATE TABLE IF NOT EXISTS document_requests (
  user_id INT UNSIGNED NOT NULL,
  idempotency_key VARBINARY(255) NOT NULL,
  request_hash BINARY(32) NOT NULL,
  response LONGTEXT NOT NULL,
  PRIMARY KEY (user_id, idempotency_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
