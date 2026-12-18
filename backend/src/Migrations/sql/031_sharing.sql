ALTER TABLE worlds
  MODIFY visibility ENUM('private','community') NOT NULL DEFAULT 'private',
  ADD galaxy_slot INT UNSIGNED NULL UNIQUE,
  ADD community_since DATETIME NULL;

ALTER TABLE world_grants
  ADD created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD revoked_at DATETIME NULL;

UPDATE worlds w JOIN (
  SELECT world_id, ROW_NUMBER() OVER (ORDER BY world_id) - 1 AS slot
  FROM worlds WHERE active_release_id IS NOT NULL
) placed ON placed.world_id = w.world_id
SET w.galaxy_slot = placed.slot;
