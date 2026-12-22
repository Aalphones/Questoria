-- Nachweis, dass ein Release schon für die Community aktiv war (ADR-041). Nur solche Releases dürfen ohne
-- Basisvertrag per Rückruf wieder aktiv werden. Belegt ist nur der heute aktive Release einer Community-Welt.
ALTER TABLE world_releases
  ADD community_approved_at DATETIME NULL;

UPDATE world_releases r JOIN worlds w ON w.world_id = r.world_id AND w.active_release_id = r.release_id
SET r.community_approved_at = COALESCE(w.community_since, CURRENT_TIMESTAMP)
WHERE w.visibility = 'community';
