CREATE TABLE mcp_tokens (
  token_hash CHAR(64) PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  kind ENUM('access','refresh','upload') NOT NULL,
  client_id CHAR(32) NOT NULL,
  scope VARCHAR(200) NOT NULL,
  family CHAR(32) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  INDEX (family),
  INDEX (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=ascii COLLATE=ascii_bin;
