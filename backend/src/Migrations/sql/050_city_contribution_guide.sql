-- Jedes neue Release trägt zur gemeinsamen Stadt bei. Die Abschnitte werden angehängt, Änderungen des Betreibers bleiben stehen.
INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at)
SELECT d.document_id, d.version + 1, v.title, CONCAT(v.body, '

## Beitrag zur gemeinsamen Stadt

Alle Welten eines Spielers bilden eine Stadt. Jedes neue Release braucht deshalb eine Basis mit `city` und ein legendäres Gebäude, sonst wird es nicht angenommen. Bereits veröffentlichte Releases bleiben spielbar. Was die anderen Welten schon beitragen, zeigt `get_city_overview`.

Eine Welt bringt mit:

- **Viertel:** `city.districts`, offen, an eine Bedingung gebunden oder als Kaufland. `ground` färbt den Boden (`grass`, `paved`, `forest`, `sand`, `snow`, `rock`).
- **Rohstoffe:** `resource`. Die Kosten der eigenen Gebäude stammen aus den Rohstoffen der Welt.
- **Ruinen:** `city.landmarks` mit `costs` und eigenem Ruinenbild.
- **Gebäude:** `building`, neue Bilder mit `sprite_base`, damit sie auf ihrer Grundfläche stehen. Die Werte stehen am erzeugten Medium unter `metadata.sprite_base`.
- **Bereiche:** `area` an einer Gebäudestufe stärkt Werkstätten in Reichweite, auch die anderer Welten.
- **Legendäres Gebäude:** genau eines je Welt.

### Legendäres Gebäude

- `legendary` am Gebäude, `max_count` 1, weder Zentrale noch Wahrzeichen, keine `recipes` und keine `production`.
- Stufe 1 ist der Grundbau und geschenkt: `costs` leer. Jeder Spielstand bekommt ihn ins Inventar.
- Je Kapitel genau eine weitere Stufe. `requires` nennt mit `mission_completed` die letzte Hauptmission dieses Kapitels, `costs` Rohstoffe der Welt.
- Ein neues Kapitel bringt also im selben Release genau eine neue Stufe. Stufen nie entfernen.
- Eine Welt ohne Kapitel darf den Grundbau allein führen.
- `world_bonus` (`production_percent`, `storage_percent`, `mission_percent`) wirkt nur hier und nur für die eigene Welt. Die höhere Stufe ersetzt die niedrigere.

### Koordinaten

Alle Flächen zählen in Rasterfeldern ab 0, nur positiv und relativ zur eigenen Welt. Wo die Welt in der Stadt liegt, bestimmt das Spiel. Flächen, die ein Spieler gekauft oder bebaut hat, werden nie überschrieben.
'), 'Beitrag zur gemeinsamen Stadt und legendäres Gebäude.', 'Questoria', 'browser', UTC_TIMESTAMP()
FROM documents d
JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version
WHERE d.slug = 'stadtausbau' AND v.body NOT LIKE '%Beitrag zur gemeinsamen Stadt%';

INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at)
SELECT d.document_id, d.version + 1, v.title, CONCAT(v.body, '
## Beitrag zur gemeinsamen Stadt

Jedes neue Release braucht eine Stadt mit legendärem Gebäude und je Kapitel genau einer weiteren Stufe. Plane beides schon beim Anlegen der Welt und bei jedem neuen Kapitel mit. Der Leitfaden `stadtausbau` (`get_guide`) sagt wie.
'), 'Pflicht zum legendären Gebäude.', 'Questoria', 'browser', UTC_TIMESTAMP()
FROM documents d
JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version
WHERE d.slug = 'ablauf' AND v.body NOT LIKE '%Beitrag zur gemeinsamen Stadt%';

UPDATE documents d
JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version + 1
SET d.version = v.version, d.updated_at = UTC_TIMESTAMP(6)
WHERE d.slug IN ('stadtausbau', 'ablauf');
