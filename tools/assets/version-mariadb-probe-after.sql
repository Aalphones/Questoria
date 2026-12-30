-- Execute after version-mariadb-probe-before.sql and actual migration 059.
INSERT INTO asset_library_versions(asset_id,family_id,version_no,preview_asset_id,credit,note) VALUES('root.png','0123456789abcdef0123456789abcdef',1,'preview.png','Original Artist','root');
INSERT INTO asset_library_versions(asset_id,family_id,version_no,parent_asset_id,credit,note) VALUES('variant.png','0123456789abcdef0123456789abcdef',2,'root.png','Original Artist','variant');
INSERT INTO asset_library_grants(asset_id,grantee_id,active) VALUES('root.png',2,1) ON DUPLICATE KEY UPDATE active=VALUES(active),updated_at=UTC_TIMESTAMP(6);
INSERT INTO asset_library_versions(asset_id,family_id,version_no,source_asset_id,credit,note) VALUES('copy.png','1234567890abcdef1234567890abcdef',1,'root.png','Original Artist','copy');
INSERT INTO asset_library_reuses(source_asset_id,target_asset_id) VALUES('root.png','copy.png');
CREATE TABLE checks_ok (label VARCHAR(100) PRIMARY KEY, passed TINYINT NOT NULL CHECK (passed=1));
INSERT INTO checks_ok SELECT 'three versions', COUNT(*)=3 FROM asset_library_versions;
INSERT INTO checks_ok SELECT 'parent revision retained', COUNT(*)=1 FROM asset_library_versions WHERE asset_id='variant.png' AND version_no=2 AND parent_asset_id='root.png';
INSERT INTO checks_ok SELECT 'only grant and own copy visible', COUNT(*)=2 FROM asset_library_versions v JOIN world_assets a ON a.asset_id=v.asset_id WHERE (a.owner_id=2 OR EXISTS(SELECT 1 FROM asset_library_grants g WHERE g.asset_id=a.asset_id AND g.grantee_id=2 AND g.active=1));
INSERT INTO asset_library_grants(asset_id,grantee_id,active) VALUES('root.png',2,0) ON DUPLICATE KEY UPDATE active=VALUES(active),updated_at=UTC_TIMESTAMP(6);
INSERT INTO checks_ok SELECT 'grant revoked', COUNT(*)=1 FROM asset_library_grants WHERE asset_id='root.png' AND grantee_id=2 AND active=0;
INSERT INTO checks_ok SELECT 'copy still visible and source hidden', COUNT(*)=1 FROM asset_library_versions v JOIN world_assets a ON a.asset_id=v.asset_id WHERE (a.owner_id=2 OR EXISTS(SELECT 1 FROM asset_library_grants g WHERE g.asset_id=a.asset_id AND g.grantee_id=2 AND g.active=1));
INSERT INTO checks_ok SELECT 'copy provenance retained', COUNT(*)=1 FROM asset_library_reuses WHERE source_asset_id='root.png' AND target_asset_id='copy.png';

UPDATE asset_library_versions SET archived_at=UTC_TIMESTAMP(6) WHERE asset_id='variant.png';
INSERT INTO checks_ok SELECT 'archive preserves version',COUNT(*)=1 FROM asset_library_versions WHERE asset_id='variant.png' AND archived_at IS NOT NULL AND version_no=2;
UPDATE asset_library_versions SET archived_at=NULL WHERE asset_id='variant.png';
INSERT INTO checks_ok SELECT 'restore preserves version',COUNT(*)=1 FROM asset_library_versions WHERE asset_id='variant.png' AND archived_at IS NULL AND version_no=2;
