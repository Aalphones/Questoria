-- Neue Medienarten am Ende der ENUM-Liste, bestehende Ordinalwerte bleiben erhalten.
ALTER TABLE jobs
  MODIFY type ENUM('image','speech','scene_compile','plan','implement','content','asset','music','sfx') NOT NULL;
