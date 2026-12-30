-- Only in an empty disposable MariaDB database. Append actual migration 059,
-- then version-mariadb-probe-after.sql. Never execute in the production DB.
CREATE DATABASE asset_test;
USE asset_test;
CREATE TABLE users(id INT UNSIGNED PRIMARY KEY);
CREATE TABLE world_assets(asset_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, sha256 BINARY(32),owner_id INT UNSIGNED NOT NULL, FOREIGN KEY(owner_id) REFERENCES users(id));
INSERT INTO users VALUES (1),(2),(3);
INSERT INTO world_assets VALUES ('root.png',UNHEX(REPEAT('11',32)),1),('variant.png',UNHEX(REPEAT('22',32)),1),('preview.png',UNHEX(REPEAT('33',32)),1),('copy.png',UNHEX(REPEAT('11',32)),2);
