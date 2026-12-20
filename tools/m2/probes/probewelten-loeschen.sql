-- Questoria: Probewelten der M2-Abnahme entfernen (20.12.2026).
-- Gelöscht werden: alle Welten der Probekonten probe_b und probe_c, dazu bei aalphones
-- die Welten „Schlussprobe A …", „Claude-Code-Entwurf" und reservierte Welten ohne Titel und ohne Inhalt.
-- „Die Wächter von Paris …" bleibt unangetastet. Konten bleiben bestehen.
-- In phpMyAdmin als Ganzes ausführen; ein abgebrochener Lauf lässt sich einfach wiederholen. Vorher deploy.cmd backup. Danach die ausgegebenen Dateien unter backend/storage/ per WinSCP löschen.

DROP TABLE IF EXISTS probe_cleanup_worlds; CREATE TABLE probe_cleanup_worlds (world_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY);

INSERT INTO probe_cleanup_worlds (world_id)
SELECT w.world_id FROM worlds w
JOIN users u ON u.id = w.owner_id
WHERE u.username IN ('probe_b', 'probe_c')
   OR (u.username = 'aalphones' AND (
        EXISTS (SELECT 1 FROM draft_objects d WHERE d.world_id = w.world_id AND d.kind = 'world'
                AND (JSON_UNQUOTE(JSON_EXTRACT(d.definition, '$.title')) LIKE 'Schlussprobe A%'
                  OR JSON_UNQUOTE(JSON_EXTRACT(d.definition, '$.title')) = 'Claude-Code-Entwurf'))
     OR EXISTS (SELECT 1 FROM world_releases r JOIN release_objects ro ON ro.release_id = r.release_id AND ro.kind = 'world'
                WHERE r.world_id = w.world_id AND JSON_UNQUOTE(JSON_EXTRACT(ro.definition, '$.title')) LIKE 'Schlussprobe A%')
     OR (w.active_release_id IS NULL
         AND NOT EXISTS (SELECT 1 FROM world_objects o WHERE o.world_id = w.world_id)
         AND NOT EXISTS (SELECT 1 FROM draft_objects d WHERE d.world_id = w.world_id))
   ))
   AND NOT EXISTS (SELECT 1 FROM draft_objects d WHERE d.world_id = w.world_id AND d.kind = 'world'
                   AND JSON_UNQUOTE(JSON_EXTRACT(d.definition, '$.title')) LIKE '%chter von Paris%');

-- Was gelöscht wird (Kontrolle):
SELECT LEFT(w.world_id, 8) AS welt, u.username AS besitzer, w.status FROM worlds w JOIN users u ON u.id = w.owner_id
WHERE w.world_id IN (SELECT world_id FROM probe_cleanup_worlds) ORDER BY u.id;

-- Dateien, die danach auf dem Server unter backend/storage/ entfernt werden können:
SELECT CONCAT('drafts/', a.asset_id) AS datei FROM world_assets a WHERE a.world_id IN (SELECT world_id FROM probe_cleanup_worlds)
UNION ALL SELECT CONCAT('quarantine/', u.upload_id) FROM asset_uploads u WHERE u.world_id IN (SELECT world_id FROM probe_cleanup_worlds)
UNION ALL SELECT CONCAT('releases/', r.release_id, '/') FROM world_releases r WHERE r.world_id IN (SELECT world_id FROM probe_cleanup_worlds)
UNION ALL SELECT CONCAT('packages/', p.package_id, '/') FROM preview_packages p JOIN drafts d ON d.draft_id = p.draft_id WHERE d.world_id IN (SELECT world_id FROM probe_cleanup_worlds);

-- Reihenfolge folgt den Fremdschlüsseln; phpMyAdmin setzt FOREIGN_KEY_CHECKS über sein eigenes Häkchen, die Prüfung bleibt deshalb an.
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
DELETE FROM statistics WHERE theme_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM player_achievements WHERE theme_id IN (SELECT world_id FROM probe_cleanup_worlds);
UPDATE worlds SET active_release_id = NULL WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM world_objects WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
UPDATE world_releases SET predecessor_id = NULL WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM world_releases WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);
DELETE FROM worlds WHERE world_id IN (SELECT world_id FROM probe_cleanup_worlds);

COMMIT;

-- Kontrolle danach: übrige Welten
SELECT LEFT(w.world_id, 8) AS welt, u.username AS besitzer, w.status FROM worlds w JOIN users u ON u.id = w.owner_id ORDER BY u.id;
DROP TABLE probe_cleanup_worlds;
