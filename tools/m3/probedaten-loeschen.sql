-- Questoria: Probedaten der M3-Abnahme entfernen (24.12.2026).
-- Gelöscht werden: die sechs Welten des Kontos probe_b, die Konten probe_b und probe_c mit Profilen und Spielständen, dazu alles an diesen Welten (auch Freigaben und Spielstände von aalphones darauf).
-- „Die Wächter von Paris …“ und beide „Probestück Altstadt“ bleiben unangetastet.
-- In phpMyAdmin als Ganzes ausführen. Vorher deploy.cmd backup. Danach die Dateien unter backend/storage/ laut Liste entfernen.
-- Bricht eine Anweisung ab, wird nichts bestätigt. Fenster neu laden und den Fehler melden.

DROP TABLE IF EXISTS probe_cleanup_worlds;
CREATE TABLE probe_cleanup_worlds (world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY);
INSERT INTO probe_cleanup_worlds (world_id) VALUES
  ('251c326cf2e5437251006b0ed984b125'),
  ('2a0c1ee3ec803b9cf406dc271087c9cd'),
  ('39245951a73bbe6346e630b55737e9de'),
  ('41e8925774c1b0a86829b7d406e6d666'),
  ('6429a8e6bfa06e4a00889eee0f26faf4'),
  ('edff14268c0cc4bf7058d74d305d993a');

-- Reihenfolge folgt den Fremdschlüsseln.
START TRANSACTION;

DELETE FROM contribution_decisions WHERE contribution_id IN (SELECT contribution_id FROM contributions WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds));
DELETE FROM contributions WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM preview_reports WHERE token_hash IN (SELECT token_hash FROM preview_links WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds));
DELETE FROM preview_links WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM release_reviews WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM preview_packages WHERE draft_id IN (SELECT draft_id FROM drafts WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds));
DELETE FROM scene_builds WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM jobs WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM asset_uploads WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM draft_requests WHERE draft_id IN (SELECT draft_id FROM drafts WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds));
DELETE FROM draft_objects WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM moderation_actions WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM reports WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM world_assets WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM drafts WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM release_objects WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM release_requests WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM world_grants WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM savegames_v2 WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM savegames WHERE theme_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM statistics WHERE theme_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM player_achievements WHERE theme_id IN (SELECT world_id FROM probe_cleanup_worlds);
UPDATE worlds SET active_release_id = NULL WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM world_objects WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
UPDATE world_releases SET predecessor_id = NULL WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM world_releases WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM worlds WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);

-- Konten. Profile ziehen Spielstände, Statistiken und Erfolge über die Fremdschlüssel mit.
DELETE FROM job_requests WHERE user_id IN (SELECT id FROM users WHERE username IN ('probe_b', 'probe_c'));
DELETE FROM mcp_tokens WHERE user_id IN (SELECT id FROM users WHERE username IN ('probe_b', 'probe_c'));
DELETE FROM oauth_codes WHERE user_id IN (SELECT id FROM users WHERE username IN ('probe_b', 'probe_c'));
DELETE FROM audit_log WHERE user_id IN (SELECT id FROM users WHERE username IN ('probe_b', 'probe_c'));
DELETE FROM player_profiles WHERE user_id IN (SELECT id FROM users WHERE username IN ('probe_b', 'probe_c'));
DELETE FROM users WHERE username IN ('probe_b', 'probe_c');

COMMIT;

DROP TABLE probe_cleanup_worlds;

-- Kontrolle: erwartet werden vier Welten, alle von aalphones, und ein Konto.
SELECT LEFT(w.world_id, 8) AS welt, u.username AS besitzer, w.status, (SELECT COUNT(*) FROM users) AS konten FROM worlds w JOIN users u ON u.id = w.owner_id ORDER BY w.world_id;
