# Phase 1: Stadtstand aus den Weltständen

Stufe heikel: Zugprüfung, Wiederholung offener Züge, Speicherversion und die Zusammenfassungen anderer Welten hängen an denselben Zustandsübergängen; ein Fehler trifft vorhandene Spielstände.

## Kontext

Lesen: README dieses Plans (Kontrakt), `docs/decisions/034`, `052`, `059`, `docs/conventions/typescript.md`, `php.md`. Code: `frontend/src/app/models/{world-progress,savegame,economy,world-actions}.types.ts`, `services/{world-actions,save-journal,save-reconcile,savegame-codec,city.rules,city-land.rules,economy.rules,production.rules}.ts`, `backend/src/Validators/SavegameValidator.php`, `backend/src/Repositories/SavegameRepository.php`, `backend/src/Authoring/CityRules.php`.

Fehlerklassen: MySQL „JSON-Spalte ändert die Schlüsselreihenfolge“ (Vergleiche gespeicherter Stände nie zeichenweise).

## Abnahmekriterien

- Ein gespeicherter Stand der Version 4 wird gelesen und als Version 5 mit `worldProgress.version` 4 geschrieben; Gebäude, Rohstoffe, Produktion, Straßen, Parzellen und Wahrzeichenplätze sind unverändert.
- `join_city` ist wiederholbar: Ein zweiter Aufruf ändert nichts, solange sich Ursprung und Land nicht überschneiden.
- Zwei Welten erhalten überschneidungsfreie Ursprünge: die erste (0,0), jede weitere rechts neben allem bekannten `land` und `closed` mit zwei Feldern Abstand, y = 0.
- Überschneiden sich zwei Ursprünge (zwei Geräte), rückt beim nächsten `join_city` die Welt mit der größeren `world_id`.
- Ein Bau auf Land einer anderen Welt wird angenommen, auch mit negativen Koordinaten; auf ihre Gebäude, Ruinen, Straßen oder verschlossenen Viertel wird er abgewiesen.
- Randstücke werden nie auf `land` oder `closed` einer anderen Welt angeboten.
- `remove_roads` wird für jede Straße auf eigenem Land angenommen, auch für eine aus dem Content und auch, wenn dadurch ein Gebäude den Anschluss verliert. Beispiel: Content-Straße bei „3,4“ entfernen → Feld ist frei und bebaubar, nach Neuladen weiterhin; `lay_roads` auf „3,4“ stellt sie wieder her. Produktion eines abgeschnittenen Gebäudes wird bis zum Entfernen abgerechnet und ruht danach.
- Ohne Nachbarschaft verhalten sich alle übrigen Züge wie zuvor.

## Checkliste

- [x] Typen nach Kontrakt. `SavegameState.version` 5, `WorldProgress.version` 4, `EMPTY_SAVEGAME_STATE` anpassen. `savegame-codec.ts`: Version 4 hochziehen, neue Felder prüfen (`stored` höchstens 512 Einträge, `origin` als Feld, `shifts`, `share`), `isReleaseBound` um 5 ergänzen.
- [x] `city.rules.ts`: `CELL_PATTERN` und `parseCell` mit optionalem Minus. `WorldRules.neighbourhood?` in `cityLayout` einmischen (Land als offene Viertel, `closed` als verschlossene, Wasser, Straßen, `occupied` als belegte Felder mit Kennung `other:<n>`). `groundReason`: `x<0`/`y<0` nur ohne Nachbarschaft als `outside`. `residents`/`workers` in `staffReason` um die Summen der Nachbarschaft ergänzen.
- [x] `economy.rules.ts` `layout()`: `natural(x)` durch ganze Zahl ersetzen, wenn `neighbourhood` gesetzt ist.
- [x] `city-land.rules.ts`: `cityParcels` und `offers` erhalten die gesperrten Rechtecke der Nachbarschaft; `shifts` verschiebt Viertel samt dem Wasser, den Straßen und Wahrzeichen, deren Feld darin liegt.
- [x] `removedRoads`: `cityLayout` zieht sie von `fixedRoads` ab; `canRemoveRoad` verliert beide Ablehnungen `road_in_use` (Content-Straße, verlorener Anschluss); der Zug in `city-moves.rules.ts` trägt Content-Felder in `removedRoads` ein, `lay_roads` nimmt sie wieder heraus; vor beiden Zügen abrechnen. Codec und `SavegameValidator.php` prüfen das Feld (höchstens 4096). Texte zu `road_in_use` und Aufrufer prüfen.
- [x] Neue Datei `services/city-share.rules.ts`: `shareOf(world, rules): CityShare`, `neighbourhoodFor(worldId, saves)`, `freeOrigin(neighbourhood, extent)`.
- [x] `world-actions.ts`: Züge `join_city` (setzt oder korrigiert `origin` und `shifts`) und `tidy_city` (eigene Gebäude ohne Land oder über fremden Gebäuden wandern nach `stored`, nur wenn die eigene `world_id` die größere ist). Nach jedem gelungenen Zug `share` neu schreiben (Muster `withUnlocks`), nur wenn `city` gesetzt ist. `join_city` und `tidy_city` in `REPEATABLE`.
- [x] `save-journal.ts` `withRules`: die gelieferten Regeln um `neighbourhood` aus den lokalen Ständen der anderen Welten desselben Profils ergänzen. Dasselbe in `append`/`replay`-Aufrufern prüfen; `previewVisit` in `savegame.service.ts` ebenso.
- [x] `SavegameValidator.php`: Version 5, Zellmuster mit Minus, `stored` (Grenze 512), `city` (Grenzen wie im Codec, `share.roads` höchstens 4096).
- [x] `CityRules.php`/`CityGrid.php`: unverändert lassen, nur prüfen, dass Content weiterhin keine negativen Koordinaten annimmt.
- [x] Speichergröße messen (siehe Risiken) und das Ergebnis im Report-Back nennen.
- [x] ADR-065 schreiben, `docs/code-map.md` um `city-share.rules.ts` ergänzen.

## Report-Back

Fertig am 29.12.2026, vor der Abnahme des Nachtateliers begonnen (Saschas Entscheidung). Nicht ausgeliefert.

- **Spielstand 5** wird gelesen und geschrieben, der Server prüft `stored`, `removedRoads` und `city`. Die vier Stände der Sicherung vom 27.12.2026 lesen sich ohne abweichendes Feld. Drei davon haben eine Basis: Nach `join_city` und `tidy_city` stehen Gebäude und Straßen unverändert, nichts wird eingelagert, nur Produktion und Aufträge sind abgerechnet.
- **Größe:** Der größte echte Stand (21 Gebäude) wächst von 61.959 auf 63.321 Byte. Künstlich: 200 Gebäude und 600 Straßen 56.509 → 70.223 Byte, mit 4096 Straßen 91.469 → 140.143 Byte. Unter 200 KiB, Straßen und Belegung bleiben deshalb einzeln.
- **Geprüft:** Typen, Lint, Build, `tools/city/probe.cjs` mit den neuen Fällen in `shared.cjs`, `check-cases.php`. In der App ist noch nichts davon zu sehen außer den entfernbaren Straßen: `join_city` löst erst Phase 2 aus.
- **Anders als geplant:** `neighbourhood` steht in Stadtfeldern je Welt statt als umgerechnete Summe, weil Überschneidungen die Kennung der anderen Welt brauchen. Neu ist `hasUnknownNeighbours` (README, Kontrakt). `road_in_use` bleibt als Absagegrund bekannt, weil alte abgetrennte Züge im Journal ihn tragen.
