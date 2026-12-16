ALTER TABLE worlds
  ADD CONSTRAINT fk_world_active_release
  FOREIGN KEY (world_id, active_release_id) REFERENCES world_releases(world_id, release_id);
