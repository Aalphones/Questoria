CREATE TABLE IF NOT EXISTS oauth_clients (
  client_id CHAR(32) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  redirect_uris JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS oauth_codes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id CHAR(32) NOT NULL UNIQUE,
  code_hash CHAR(64) UNIQUE,
  client_id CHAR(32) NOT NULL,
  user_id INT UNSIGNED,
  redirect_uri VARCHAR(500) NOT NULL,
  challenge CHAR(43) NOT NULL,
  scope VARCHAR(200) NOT NULL,
  resource VARCHAR(300),
  state VARCHAR(500),
  status ENUM('pending','approved','denied','used') NOT NULL,
  family CHAR(32),
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX (expires_at),
  FOREIGN KEY (client_id) REFERENCES oauth_clients(client_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
