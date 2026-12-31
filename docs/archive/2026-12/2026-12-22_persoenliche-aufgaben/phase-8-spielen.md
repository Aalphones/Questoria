# Phase 8 · Mit persönlichen Aufgaben spielen

Stand 30.12.2026 · complete · Spielabnahme ausstehend

## Kontext

[Kontrakt](README.md) (Routen) · A/services/{content.service,run-store.service,world-actions,savegame-codec,data-draw}.ts, A/features/episode/{episode,episode-run}.ts, A/models/{game-state,savegame,world-actions}.types.ts, [ADR-031](../../../decisions/031-spielstandrevisionen.md), [ADR-034](../../../decisions/034-spielstand-und-konflikte.md).

Ein Lauf speichert gezogene Werte und je Ziehplatz die restlichen Element-IDs (`DrawState.remaining`), nicht den Pool. Wechselt der Pool mitten im Lauf, findet `draw` diese IDs nicht mehr und die Aufgabe endet im Fehler. Deshalb merkt sich der Lauf seine Sätze.

## Umsetzung

- [x] `StoredRun` und `SavegameRun`: optionales Feld `taskSets: Record<pool_id, set_id>`, nur gesetzt, wenn mindestens ein Satz gilt. `readRun` in `savegame-codec.ts` und die Aktion `run_started` samt Reducer ergänzen. Fehlt das Feld, gelten Standardaufgaben. Bei `resume` immer den gespeicherten Wert behalten.
- [x] `ContentService.getActiveTaskSets(release, profileId)` ohne Zwischenspeicher und `getTaskSet(profileId, setId)` mit Zwischenspeicher je Sitzung, weil ein Satz unveränderlich ist. Zwischenspeicher bei Sitzungswechsel leeren wie `pools`. In der Vorschau liefert die erste Methode eine leere Liste.
- [x] `episode.ts`: Bei Missionen mit `data_pool_ids` vor einem neuen Lauf die aktiven Sätze laden, auf die Pools der Mission beschränken und an `startAt` geben. Schlägt der Abruf fehl, mit Standardaufgaben starten und warnen, die Mission bleibt spielbar. Missionen ohne Pools fragen nichts ab.
- [x] `loadEventConfig`: Je Pool den Satz aus `run.taskSets` laden, sonst `getDataPool`. Weicht die gelieferte `id` vom Pool ab, Fehlerpfad. Kann ein bereits gebundener Satz nicht geladen werden, Fehlermeldung mit Rückweg, kein stiller Wechsel der Aufgaben.
- [x] Lernprotokoll aus Phase 3: `set_id` des verwendeten Satzes mitsenden.
- [x] Prüfen, wie ein vor dem Update geöffneter Tab einen Stand mit `taskSets` behandelt (`record` lehnt unbekannte Felder ab). Verliert er Daten, vor dem ersten Schreiben die Versionssperre aus ADR-034 verwenden. Ergebnis im Report-Back.
- [x] ADR-067 um den Abschnitt „Bindung im Lauf“ ergänzen, `docs/code-map.md` nachziehen.

## Abnahmekriterien

- [ ] Profil 1 spielt den persönlichen Satz mit eigenem Bild und eigener Aufnahme, Profil 2 eines anderen Nutzers die Standardaufgaben.
- [ ] Neuer Satz während eines Laufs mit Runden und `shuffle`: Der Lauf endet mit den alten Aufgaben, auch nach Neuladen und auf einem zweiten Gerät. Der nächste Lauf nutzt die neuen.
- [ ] Ohne Netz beim Start erscheinen Standardaufgaben oder die übliche Lademeldung, keine leere Bühne.
- [ ] Sterne, Belohnung und Wiederholungsschutz sind mit und ohne Satz gleich. Alte Spielstände laden unverändert.
- [x] `npm run lint` und `npm run build` sind grün.

## Report-Back

Abgleich vom 30.12.2026 mit dem ausgelieferten Stand. Die Bindung war bereits im gemeinsamen Missionsstart vorhanden. Der Abruf endet jetzt beim Verlassen der Mission. Auch das Laden einer gebundenen Version hat das bestehende Zeitlimit von zwölf Sekunden und führt bei Zeitüberschreitung zum Rückweg. Der Server vergleicht vor dem Schreiben unter Revisionssperre die Spielstandversion und weist ältere Tabs mit `update_required` zurück.

Lokale Prüfung mit Reducer, Codec und Ziehung für Version 7 mit persönlichem Satz und Version 6 mit Standardpool. Nach dem Einlesen und Fortsetzen blieben unbestätigte Teilwahl, Ziehzustand und nächste Ziehung erhalten. Der Neustart übernahm Satz B ohne alte Auswahl. PHP-Poolprobe, Angular-Typprüfung, Lint und Produktionsbuild erfolgreich, mit CSS-Budgetwarnungen. Die offenen Kästchen betreffen die Spielabnahme.

Implementiert: Laufbindung, Versionssperre (7), altes Release bis Laufabschluss, exakte per-Origin-Lernprotokolle, profil-/releasebezogener Zugriff. Technische Browserregel-Probe mit echtem Reducer/Codec/Draw und zwei Profil-Versionen: unveränderte Bindung bei Resume, Neuladen und simulierter zweiter Geräte-Lesesicht; neue Version erst im nächsten Lauf; Drop/Wechsel und neues Release abgelehnt. Version 6 ohne Bindung bleibt lesbar. PHP-Probe bestätigt gültige Bindung und Ablehnung fehlerhafter IDs, zwei persönliche Herkunftsziele und Profiltrennung. `ngc` erfolgreich. Kein manueller Spieltest und keine Auslieferung; echte Mehrgeräte-/OAuth-, Netzwerk- und Produktprüfungen stehen aus.
