CREATE TABLE IF NOT EXISTS asset_library_versions (
  asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  family_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  version_no INT UNSIGNED NOT NULL,
  parent_asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  source_asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  preview_asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  source_ref VARCHAR(160) NULL,
  credit VARCHAR(255) NOT NULL,
  note VARCHAR(500) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  archived_at DATETIME(6) NULL,
  UNIQUE (family_id, version_no),
  FOREIGN KEY (asset_id) REFERENCES world_assets(asset_id),
  FOREIGN KEY (parent_asset_id) REFERENCES world_assets(asset_id),
  FOREIGN KEY (source_asset_id) REFERENCES world_assets(asset_id),
  FOREIGN KEY (preview_asset_id) REFERENCES world_assets(asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS asset_library_grants (
  asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  grantee_id INT UNSIGNED NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (asset_id, grantee_id),
  INDEX (grantee_id, active),
  FOREIGN KEY (asset_id) REFERENCES asset_library_versions(asset_id),
  FOREIGN KEY (grantee_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS asset_library_reuses (
  source_asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  target_asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (source_asset_id, target_asset_id),
  INDEX (target_asset_id),
  FOREIGN KEY (source_asset_id) REFERENCES world_assets(asset_id),
  FOREIGN KEY (target_asset_id) REFERENCES world_assets(asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
