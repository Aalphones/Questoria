CREATE TABLE draft_requests (
  draft_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  idempotency_key VARBINARY(255) NOT NULL,
  request_hash BINARY(32) NOT NULL,
  response JSON NOT NULL,
  PRIMARY KEY (user_id, draft_id, idempotency_key),
  FOREIGN KEY (draft_id, user_id) REFERENCES drafts(draft_id, created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
