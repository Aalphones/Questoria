# Phase 17 · Silbenschmiede `word_loom` und lebendes Bilderbuch `scene_instruction`

## Kontext

[Kontrakt](README.md#kontrakt-neue-eventtypen) · [word_loom](../../../planning/2026-12-24_lexoria/Lexoria.md#2-word_loom--die-silbenschmiede), [scene_instruction](../../../planning/2026-12-24_lexoria/Lexoria.md#3-scene_instruction--das-lebende-bilderbuch) · [Checkliste je neuem Eventtyp](../2026-12-24_spielausbau/README.md#checkliste-je-neuem-eventtyp) (alle Punkte) · die Komponente aus Phase 16 als Muster.

## Umsetzung

- [ ] Beide Typen nach Kontrakt, jede Checklistenstelle, je Typ ein Commit.
- [ ] `word_loom`: Tippen auf einen belegten Platz holt den Stein zurück; bei falscher Folge erklingen die Segmente in der gelegten Reihenfolge; bei Erfolg die Ganzwortaufnahme.
- [ ] `scene_instruction`: erst Gegenstand, dann Ziel; getrennte Trefferflächen für auf und unter; die Rückmeldung beschreibt die Handlung.
- [ ] Zeilen in `JSON_SCHEMA_REFERENCE.md` 5.0, je zwei Beispiele in `mechanics.json`, Zeilen in `learning-record.ts`.

## Abnahmekriterien

- [ ] Beispiele ohne Blocker. „Mama“ mit zwei gleich klingenden Silben funktioniert. Touch, Maus, Tastatur, Neuladen. Lint und Build grün.

## Report-Back
