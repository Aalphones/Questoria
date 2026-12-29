# Findings

Format: `- [ ] → Phase N: <Erkenntnis>`

- [x] → Phase 4: Das Pflaster unter Gebäuden kommt seit Phase 0 aus der Nachbarstraße oder dem Nachbarplatz; die Bodenarten (`ground`) dürfen diese Regel nicht überdecken.
- [ ] → Phase 7: Leitfaden und Autorenprüfung nennen `sprite_base` für neue Stadt-Sprites.
- [ ] → Phase 7: Leitfaden beschreibt das legendäre Gebäude (`legendary`, `world_bonus`, Regeln in `CityRules::legendary`); ohne Gebäude im Content bleibt Phase 6 unsichtbar.
- [x] → Phase 3: Die neue Oberfläche nutzt aus `features/base/` `city/`, `city-note/`, `price/`, `idea-board/`, `production-panel/`, `building-list/` und `benefits/`. Vor dem Löschen von `features/base/` dorthin verschieben, wo sie bleiben.
- [x] → Phase 4: `stadt/:themeId` bleibt die Zielroute. `/stadt?welt=<id>` führt dorthin und rückt die gewünschte Welt in die Mitte.
- [x] → Phase 2: `join_city` und `tidy_city` erst auslösen, wenn die Stände aller Welten geladen und abgeglichen sind (nach `ensureLoaded`). Das Journal ist schon vorher offen; mit einer unvollständigen Nachbarschaft würden Gebäude auf fremdem Land zu Unrecht eingelagert.
- [x] → Phase 2: Die Ansicht prüft mit denselben Regeln wie der Zug, also mit `SaveJournal.inCity(...)` statt mit den nackten Release-Regeln. Sonst zeigt der Rahmen Grün und der Zug lehnt ab.
- [x] → Phase 2: Ein Einlagern durch `tidy_city` meldet die Wirkung `buildings_stored` mit den Instanz-IDs. Bis zum Inventar aus Phase 3 braucht der Spieler dafür einen Hinweis.
- [x] → Phase 2: Backend und Frontend zusammen ausliefern, Backend zuerst. Ein altes Backend lehnt Spielstand 5 ab.
- [x] → Phase 3: `storeBuilding` in `city-moves.rules.ts` lagert schon ein Gebäude ein, samt Vorrat ins Zentrallager. Für `store_building` und `rearrange` wiederverwenden.
- [x] → Phase 4: `nearestPlace` berücksichtigt jetzt offenes Land aller geladenen Welten. Straßen auf fremdem Land legt und entfernt der Zug der Welt, der das Land gehört.
- [x] → Phase 5: `share.areas` bleibt bis dahin leer. Codec und `SavegameValidator.php` prüfen das Feld schon.
