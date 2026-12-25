-- Einmaliges Aufräumen der Galaxie: „Probestück Altstadt“ und die Probekopie des Laternenhofs verschwinden aus dem Katalog.
-- Die Daten samt Spielständen bleiben; status = 'active' holt eine Welt zurück. Auf anderen Datenbanken trifft nichts zu.
UPDATE worlds SET status = 'withdrawn', galaxy_slot = NULL
WHERE world_id IN ('6ec32088ff6a4c49fb076aa6775fd507', 'ec72e80acd3336139a9a77765d6df669');

-- Der Laternenhof zieht auf den freien Heimatplatz.
UPDATE worlds SET galaxy_slot = 0
WHERE world_id = '59f101935a93e57fb08ed0cc94a0c629'
  AND NOT EXISTS (SELECT 1 FROM (SELECT world_id FROM worlds WHERE galaxy_slot = 0) AS occupied);
