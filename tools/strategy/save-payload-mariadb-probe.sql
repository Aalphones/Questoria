-- Execute only in an empty disposable test database AFTER migrations 002, 003, 014, 026 and 058.
INSERT INTO users (username,email,password_hash) VALUES ('testing','test@example.invalid','not-real');
INSERT INTO player_profiles(user_id,display_name) VALUES (1,'A'),(1,'B');
INSERT INTO worlds(world_id,owner_id) VALUES ('fixture-world',1);
START TRANSACTION;
INSERT INTO savegames_v2(episode_id,node_id,game_state_json,profile_id,world_id,revision) VALUES(NULL,NULL,'{"version":6}',1,'fixture-world',1);
INSERT INTO strategy_save_payloads(profile_id,world_id,revision,slot,payload,sha256) VALUES(1,'fixture-world',1,'run',REPEAT('a',180000),SHA2(REPEAT('a',180000),256));
COMMIT;
START TRANSACTION;
SELECT game_state_json FROM savegames_v2 WHERE profile_id=1 AND world_id='fixture-world' AND revision=1 FOR UPDATE;
UPDATE savegames_v2 SET game_state_json='{"version":6,"state":2}',revision=revision+1 WHERE profile_id=1 AND world_id='fixture-world' AND revision=1;
INSERT INTO strategy_save_payloads(profile_id,world_id,revision,slot,payload,sha256) VALUES(1,'fixture-world',2,'run',REPEAT('b',200000),SHA2(REPEAT('b',200000),256));
COMMIT;
SELECT s.revision, LENGTH(r.payload) AS bytes, BINARY r.sha256=BINARY SHA2(r.payload,256) AS digestMatches FROM savegames_v2 s LEFT JOIN strategy_save_payloads r ON r.profile_id=s.profile_id AND r.world_id=s.world_id AND r.revision=s.revision AND r.slot='run' WHERE s.profile_id=1 AND s.world_id='fixture-world';
UPDATE savegames_v2 SET revision=revision+1 WHERE profile_id=1 AND world_id='fixture-world' AND revision=1;
SET @stale_count=ROW_COUNT();
START TRANSACTION;
UPDATE savegames_v2 SET revision=3 WHERE profile_id=1 AND world_id='fixture-world' AND revision=2;
INSERT INTO strategy_save_payloads(profile_id,world_id,revision,slot,payload,sha256) VALUES(1,'fixture-world',3,'run','future',SHA2('future',256));
ROLLBACK;
-- assertion with CHECK constraints, failure causes bootstrap exit
CREATE TABLE test_assertion (ok INT CHECK (ok=1));
INSERT INTO test_assertion SELECT revision=2 AND (SELECT COUNT(*) FROM strategy_save_payloads WHERE revision=3)=0 FROM savegames_v2 WHERE profile_id=1;
INSERT INTO test_assertion SELECT @stale_count=0;
INSERT INTO test_assertion SELECT LENGTH(payload)=200000 AND BINARY sha256=BINARY SHA2(payload,256) FROM strategy_save_payloads WHERE profile_id=1 AND revision=2 AND slot='run';
INSERT INTO test_assertion SELECT COUNT(*)=0 FROM strategy_save_payloads WHERE profile_id=2;
INSERT INTO test_assertion SELECT COUNT(*)=2 FROM strategy_save_payloads WHERE profile_id=1 AND world_id='fixture-world';
DELETE FROM savegames_v2 WHERE profile_id=1 AND world_id='fixture-world';
INSERT INTO test_assertion SELECT COUNT(*)=0 FROM strategy_save_payloads WHERE profile_id=1;
