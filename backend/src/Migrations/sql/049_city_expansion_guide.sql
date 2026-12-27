-- Leitfaden `stadtausbau` (ADR-059). Ablauf und Konzeptvorlage bekommen einen Verweis darauf.
INSERT IGNORE INTO documents (document_id, kind, slug, title, summary, version, created_at, updated_at) VALUES
('6c656974666164656e00000000000008', 'guide', 'stadtausbau', 'Stadtausbau: die Stadt wächst mit der Geschichte',
 'Vor jedem neuen Kapitel, Gebiet oder Level einer Welt mit Stadt lesen: Sonderbauten, Ruinen, Kaufland, Wohnhäuser.', 1, UTC_TIMESTAMP(), UTC_TIMESTAMP(6));

INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at) VALUES
('6c656974666164656e00000000000008', 1, 'Stadtausbau: die Stadt wächst mit der Geschichte', 'Hat eine Welt eine Stadt, gehört zu jedem neuen Kapitel, Gebiet oder größeren Level die Frage: Welches Bauwerk kommt dadurch in die Stadt? Die Antwort steht im selben Entwurf wie die Geschichte, es gibt keinen eigenen Arbeitsablauf.

## Jedes Mal prüfen

1. Stand lesen: `base` und `building` der Welt mit `list_content` und `get_content`. Die Felder erklärt `get_schema` für diese beiden Arten.
2. Welcher Ort der Geschichte soll in der Stadt weiterleben? Je sinnvoller Erweiterung ein oder zwei einzigartige Bauwerke, nicht eins je kleinem Level.
3. Passt keines, das im Konzept unter „Stadtausbau“ in einem Satz begründen.
4. Zuerst vorhandene Medien nehmen (`search_assets`). Neue Bilder nur nach Absprache.
5. `validate_draft` zeigt unter `city` Kaufland, Ruinen, Auslöser, Preise, Nutzen und Bilder auf einen Blick. Danach in der Vorschau ansehen.

## Sonderbau als Ruine

- Gebäude: `max_count` 1, `category` `landmark`, je Stufe ein eigenes Bild, `description` mit Sprachaufnahme.
- Eintrag in `city.landmarks` der Basis: Platz in einem Viertel, `ruin_sprite_asset_id`, `ruin_text`, `costs`.
- `requires` versteckt die Ruine bis zu einem Meilenstein der Geschichte, etwa `mission_completed`.
- Nutzen kommt aus vorhandenen Feldern: `storage_bonus`, `production`, `recipes`, `perks`, `residents`. Er wirkt erst, wenn das Bauwerk steht, und nur einmal.
- Kosten aus Fundstücken nur, wenn die Welt genug davon für alle Ruinen und Kaufviertel hergibt.
- Die Geschichte verlangt nie einen Kauf oder Wiederaufbau, außer das Konzept will es ausdrücklich. Der Nachweis kauft kein Land.

## Kaufland

- Ein Viertel mit `costs` bleibt grau. Antippen zeigt Größe, Preis und Ruinen, gekauft wird nur mit dem Knopf. Es grenzt an ein Viertel, über das man herankommt.
- `city.expansion` bietet rechts und unter dem Raster immer neue Stücke an. `columns` und `rows` teilen die Maße der Basis, `lands` sind die Vorlagen mit Name und Wasser.
- Preise: Der erste Kauf ist nach wenigen Missionen erreichbar. `cost_step` hebt ihn sanft an, `max_steps` deckelt. Der höchste Preis muss ins größte Lager passen.
- Randstücke kosten nur Rohstoffe, die es immer wieder gibt. Sie bringen keine Funde und Belohnungen.

## Wohnhäuser

- `max_count` null erlaubt ein Gebäude beliebig oft, etwa Wohnhäuser. Jedes Exemplar kostet neu. Sonderbauten, Zentrale und Wahrzeichen behalten eine Grenze.

## Spätere Releases

- Kennungen von Vierteln und Gebäuden nie ändern oder wiederverwenden. Gekauftes Land nicht entfernen, offene Viertel nicht nachträglich verkaufen, `expansion` nicht streichen. Sonst bleiben Spieler auf dem alten Release.
- Steht dort, wo eine neue Ruine hinsoll, schon ein Haus oder eine Straße des Spielers, weicht sie auf einen freien Platz aus. Nichts Gebautes rückt weg.
- Neue Ruinen dürfen deshalb in vorhandene Viertel. Ein neues Viertel für das Kapitel ist schöner.', '', 'Questoria', 'browser', UTC_TIMESTAMP());

-- Der Verweis wird angehängt, Änderungen des Betreibers am Text bleiben stehen.
INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at)
SELECT d.document_id, d.version + 1, v.title, CONCAT(v.body, '
## Stadt mitdenken

Hat die Welt eine Stadt, prüfe bei jedem neuen Kapitel, Gebiet oder größeren Level, welches Sonderbauwerk oder welche Ruine dazugehört. Der Leitfaden `stadtausbau` (`get_guide`) sagt wie.
'), 'Stadtausbau bei neuen Kapiteln prüfen.', 'Questoria', 'browser', UTC_TIMESTAMP()
FROM documents d
JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version
WHERE d.slug = 'ablauf' AND v.body NOT LIKE '%stadtausbau%';

INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at)
SELECT d.document_id, d.version + 1, v.title, CONCAT(v.body, '
## Zur Stadt

Welten mit Stadt ergänzen das Konzept um diese Gliederung, Einzelheiten im Leitfaden `stadtausbau`.

```markdown
## Stadtausbau

| Kapitel oder Gebiet | Bauwerk und Ruine | Viertel oder Kaufland | Auslöser | Kosten | Nutzen nach dem Wiederaufbau | Bilder |
|---|---|---|---|---|---|---|

Kein neues Bauwerk: in einem Satz begründen.
```
'), 'Gliederung für den Stadtausbau ergänzt.', 'Questoria', 'browser', UTC_TIMESTAMP()
FROM documents d
JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version
WHERE d.slug = 'konzeptvorlage' AND v.body NOT LIKE '%stadtausbau%';

UPDATE documents d
JOIN document_versions v ON v.document_id = d.document_id AND v.version = d.version + 1
SET d.version = v.version, d.updated_at = UTC_TIMESTAMP(6)
WHERE d.slug IN ('ablauf', 'konzeptvorlage');
