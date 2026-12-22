# Phase 8 · Mit persönlichen Aufgaben spielen

## Kontext

[Kontrakt](README.md) (Routen) · A/services/{content.service,run-store.service,world-actions,savegame-codec,data-draw}.ts, A/features/episode/{episode,episode-run}.ts, A/models/{game-state,savegame,world-actions}.types.ts, [ADR-031](../../decisions/031-spielstandrevisionen.md), [ADR-034](../../decisions/034-spielstand-und-konflikte.md).

Ein Lauf speichert gezogene Werte und je Ziehplatz die restlichen Element-IDs (`DrawState.remaining`), nicht den Pool. Wechselt der Pool mitten im Lauf, findet `draw` diese IDs nicht mehr und die Aufgabe endet im Fehler. Deshalb merkt sich der Lauf seine Sätze.

## Umsetzung

- [ ] `StoredRun` und `SavegameRun`: optionales Feld `taskSets: Record<pool_id, set_id>`, nur gesetzt, wenn mindestens ein Satz gilt. `readRun` in `savegame-codec.ts` und die Aktion `run_started` samt Reducer ergänzen. Fehlt das Feld, gelten Standardaufgaben. Bei `resume` immer den gespeicherten Wert behalten.
- [ ] `ContentService.getActiveTaskSets(release, profileId)` ohne Zwischenspeicher und `getTaskSet(profileId, setId)` mit Zwischenspeicher je Sitzung, weil ein Satz unveränderlich ist. Zwischenspeicher bei Sitzungswechsel leeren wie `pools`. In der Vorschau liefert die erste Methode eine leere Liste.
- [ ] `episode.ts`: Bei Missionen mit `data_pool_ids` vor einem neuen Lauf die aktiven Sätze laden, auf die Pools der Mission beschränken und an `startAt` geben. Schlägt der Abruf fehl, mit Standardaufgaben starten und warnen, die Mission bleibt spielbar. Missionen ohne Pools fragen nichts ab.
- [ ] `loadEventConfig`: Je Pool den Satz aus `run.taskSets` laden, sonst `getDataPool`. Weicht die gelieferte `id` vom Pool ab, Fehlerpfad. Kann ein bereits gebundener Satz nicht geladen werden, Fehlermeldung mit Rückweg, kein stiller Wechsel der Aufgaben.
- [ ] Lernprotokoll aus Phase 3: `set_id` des verwendeten Satzes mitsenden.
- [ ] Prüfen, wie ein vor dem Update geöffneter Tab einen Stand mit `taskSets` behandelt (`record` lehnt unbekannte Felder ab). Verliert er Daten, vor dem ersten Schreiben die Versionssperre aus ADR-034 verwenden. Ergebnis im Report-Back.
- [ ] ADR-043 um den Abschnitt „Bindung im Lauf“ ergänzen, `docs/code-map.md` nachziehen.

## Abnahmekriterien

- [ ] Profil 1 spielt den persönlichen Satz mit eigenem Bild und eigener Aufnahme, Profil 2 eines anderen Nutzers die Standardaufgaben.
- [ ] Neuer Satz während eines Laufs mit Runden und `shuffle`: Der Lauf endet mit den alten Aufgaben, auch nach Neuladen und auf einem zweiten Gerät. Der nächste Lauf nutzt die neuen.
- [ ] Ohne Netz beim Start erscheinen Standardaufgaben oder die übliche Lademeldung, keine leere Bühne.
- [ ] Sterne, Belohnung und Wiederholungsschutz sind mit und ohne Satz gleich. Alte Spielstände laden unverändert.
- [ ] `npm run lint` und `npm run build` sind grün.

## Report-Back
