# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [x] → Phase 4: Die [Nutzerverwaltung](../../archive/2026-12/2026-12-22_nutzerverwaltung/phase-5-leitfaeden.md) baut einen Leitfaden-Speicher mit `get_guide`. Vor `get_learning_guide` prüfen, ob ein Leitfaden `lernaufgaben` darin genügt, statt ein zweites Werkzeug mit eigener Textablage zu bauen.
- [x] → Phase 3: Der Spielausbau hat drei Aufgabentypen ergänzt (`platformer`, `memory`, `light_sequence`). Die Typ-Tabelle in `learning-record.ts` braucht Zeilen für alle drei, beim Klettern mit mehreren Fragen je Event.
- [x] → Phase 5: Gebundene Aufnahmen auch für Memory, Lichterfolge und je Klettertor übernehmen.
- [x] → Phase 3: Die Route verlangt je Ergebnis `mode` und `occurred_at` mit Zeitzone. Beim Klettern je Tor `item` hochzählen, sonst bleibt nur das erste Tor. `step` ist der Platz des Events in der Mission (`eventIndex`), daraus liest der Server die ausgelagerte Aufgabe, ein `event_ref` wird nicht gesendet.
- [x] → Phase 7: `LearningRepository::objectives` liest das Lernziel immer aus dem Release-Pool. Bei gesetzter `set_id` muss es aus `task_sets` kommen, und zwar nur aus einem Satz desselben Profils.
- [x] → Phase 4: Bei `platformer` ist `duration_ms` je Tor die Dauer des ganzen Levels, und abgebrochene Aufstiege liefern keine Zeilen. Auswertungen dürfen die Dauer nicht über Tore summieren und nicht als Zeit je Frage ausgeben.
- [ ] → Phase 9: `tools/m3/run.sh` bricht beim Einreichen mit `missing_city` ab, weil die Beispielwelten in `data/_authoring/examples/m3/` keine Stadt haben. Vor der lokalen Abnahme Basis mit `city` ergänzen, sonst läuft die Probe nicht durch.
