# Phase 5 · Aufnahmen und alle Aufgabentypen dynamisch

## Kontext

[Kontrakt](README.md) · [ADR-038](../../decisions/038-datenpools-und-dynamische-felder.md), B/Authoring/{DataFlow,MissionFlow,DraftGraph,VariantRules,DraftValidator}.php, A/features/episode/resolve-data.ts, A/features/events/{question-audio.ts,number-line,image-search,multiple-choice}/, T/schemas/v2/{content.schema.json,catalog.json,mechanics.json}, T/JSON_SCHEMA_REFERENCE.md Abschnitte 5.0, 5.3–5.8 und „Datenpools und dynamische Felder“.

Zwei Lücken stehen persönlichen Aufgaben im Weg: Bei dynamischer Frage verbietet `DataFlow::check` jede Aufnahme (`dynamic_audio`), weil eine feste Aufnahme nicht zum wechselnden Text passt. Und `number_line` und `image_search` gibt es nur ausgelagert, sie können also nicht aus einem Pool gespeist werden.

## Umsetzung

- [ ] Schema v2: `question_audio_path` aller sechs bewerteten Typen zusätzlich als `text_binding` erlauben.
- [ ] `DataFlow`: `/question_audio_path` mit Typ `voice` in `QUESTION`. `dynamic_audio` greift nur noch, wenn die Frage dynamisch und die Aufnahme fest ist. Hinweis: „Aufnahme ebenfalls aus dem Pool einsetzen oder entfernen.“ Bei gebundener Aufnahme muss jeder ziehbare Eintrag eine haben, das leistet die vorhandene Typprüfung.
- [ ] `resolve-data.ts` und `MissionFlow::playable`: `$asset` mit Rolle `voice` im Feld `question_audio_path` zur Medien-ID auflösen, wie es für Antwortbilder geschieht.
- [ ] `number_line` in v2 auch inline. Bindbar: Frage, Aufnahme, `/min`, `/max`, `/target`, `/step`, `/label_every` als `number`. Nach dem Einsetzen gelten die vorhandenen Regeln (Zahl liegt auf einem Feld).
- [ ] `image_search` in v2 auch inline. Bindbar: Frage, Aufnahme, `/image` als `background`, `/targets` als Liste mit `label`, `x`, `y`, `radius`, `/find_all` als `boolean`, `/find_count` als `number`. `validItem` um diese Zeile ergänzen.
- [ ] Alle Stellen nachziehen, die Inline-Typen aufzählen: `DraftGraph::dynamics`, `fields` in `resolve-data.ts`, `event`-Verzweigung im Schema, `mechanics.json`, `ContentSchemaCatalog`, `DraftValidator::media` (Rolle `background` für das Suchbild). Ergebnisausgaben (`PRODUCERS`) bleiben unverändert.
- [ ] Vorlesen: Gibt es eine Aufnahme, spricht sie, sonst die Computerstimme wie bisher. Keine Änderung an `NarrationService`.
- [ ] `JSON_SCHEMA_REFERENCE.md` Typ-Tabelle und Beispiele im selben Commit, ADR-038 um einen Nachtrag mit den neuen Feldern.

## Abnahmekriterien

- [ ] Eine Mission zieht je Runde eine andere Frage mit passender Aufnahme und passendem Bild. Nach Neuladen bleibt beides gleich.
- [ ] Zahlenstrahl und Suchbild spielen aus einem Pool. Ein Ziel außerhalb des Strahls wird mit Pool-Eintrag im Hinweis abgelehnt.
- [ ] Feste Aufnahme bei dynamischer Frage wird weiter abgelehnt. Die Beispielwelten aus `tools/m3/run.sh` bestehen unverändert.
- [ ] `composer lint`, `npm run lint`, `npm run build` sind grün.

## Report-Back
