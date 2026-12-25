# Phase 5 · Klettern als Eventtyp mit 0 bis 5 Fragentoren

## Kontext

[Kontrakt `platformer`](README.md#eventtyp-platformer) und [Checkliste](README.md#checkliste-je-neuem-eventtyp) · Entwurf: „Klettern mit Fragentor“ · A/features/events/platformer/ (Bewegung, steht), A/features/probe/{probe-game,probe-stage,probe-renderer,probe-state}.ts als Vorlage für Schleife, Steuerung und Farbe, A/features/episode/{episode-run,event-type-map,resolve-data}.ts, A/models/event-runtime.types.ts, A/services/{mission-result,world-actions,star.rules}.ts, B/Authoring/{VariantRules,MissionFlow,DataFlow,RoundRules,EconomyCatalog}.php, `tools/platformer/`, [ADR-047](../../../decisions/047-platformer-auf-2d-canvas.md), [Urteil über das Probestück](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026).

## Umsetzung

- [x] ADR-050 anlegen. `level.ts` um `!`, `1`, `2`, `3`, `$` und die Schranke erweitern: `gates` mit Auslöser, Antwortblöcken und Spalte der Schranke. Fehler nennen wie bisher Zeile und Spalte. Antwortblöcke tragen wie eine Plattform, die geschlossene Schranke ist fest.
- [x] `physics.ts`: Zustand um `openGates` und `answerSteps` (stehend auf einem Block, 36 Schritte lösen aus) erweitern, neue Ereignisse `gate_entered`, `gate_answered`, `gate_opened`. Der Auslöser ist Haltepunkt. Vorhandene Messungen in `tools/platformer/probe.cjs` bleiben grün, dazu drei neue: Tor ohne Antwort nicht zu umgehen, falsche Antwort öffnet nicht, richtige öffnet genau einmal.
- [x] `platformer.ts` mit `platformer-game.ts` (Schleife außerhalb von Angular) nach dem Muster von `probe-game.ts` und `probe-stage.ts`, vorerst mit einfachen Formen in den Farben des Weltkleids. Kein Import aus `features/probe/`; was gebraucht wird, zieht nach `features/events/platformer/` um, und `features/probe/` nutzt es von dort weiter.
- [x] Bildschirm wie im Entwurf: Pause oben links, Vorrat oben rechts mit den im Lauf gesammelten Fäden, Knöpfen und Fundstücken, unten links zwei Laufknöpfe, unten rechts Sprung, nur bei Berührung. Am Tor erscheint oben mittig die Fragezeile mit Abspiel-Symbol, die Antworten stehen auf den Blöcken im Level.
- [x] Tastatur: Pfeile oder A und D, Sprung mit Leertaste, Pfeil hoch oder W, Pause mit Escape. Bei `pointercancel`, Fokusverlust und verdecktem Tab alle Eingaben lösen und pausieren.
- [x] Pausenmenü zusätzlich mit „Hilf mir rüber“ und „Zum letzten Haltepunkt“. Eine Live-Region nennt Frage, Antworten mit Lage und Ergebnis.
- [x] Zwischenstand über `trackInteraction`: Haltepunkt, offene Tore, erste Wahl je Tor, Fehler, gefundene Fäden und Knöpfe, geöffnete Kästchen. Gesichert bei Haltepunkt, Antwort und Ziel.
- [x] Ergebnis nach Kontrakt. `loot` rechnet Funde in Rohstoffe um; `mission_completed` in `world-actions.ts` bucht `collected` über `reward.rules.ts` (freier Platz, Rest wird als „Lager voll“ genannt). Es zählen nur Rohstoffe, die `loot` dieses Events nennt, höchstens so viele, wie das Level enthält.
- [x] Knöpfe und Fundstücke zählen je Mission einmal: `foundButtons` im Spielstand. Weil der Spielstand erst in Phase 9 wächst, hebt schon diese Phase `state.version` auf 4 und `worldProgress.version` auf 3 mit allen drei neuen Feldern, `savegame-codec.ts` liest 2 bis 4. `B/Validators/SavegameValidator.php` nimmt Version 4 mit `worldProgress.version` 3 an, Version 2 und 3 unverändert.
- [x] `collected_at_least` ist mit diesem Typ erreichbar: Sperre in `EconomyCatalog::goal` nur noch, wenn die Mission kein Klettern mit passendem `loot` enthält.
- [x] Alle 13 Punkte der Checkliste. Bewertet zählt das Event nur mit mindestens einem Tor: `SCORED_EVENT_TYPES` und `RoundRules::SCORED` bekommen dafür je eine Funktion über Typ und Konfiguration, alle Aufrufer ziehen um.

## Abnahmekriterien

- [ ] Ein Level mit null, eines mit einem und eines mit fünf Toren spielt in der Entwurfsvorschau bis zur Tür, quer und hochkant ab 360 Pixel, mit Finger, Maus und Tastatur.
- [x] Laufen halten und springen geht gleichzeitig mit zwei Fingern. Nach Tabwechsel läuft keine Eingabe weiter.
- [x] Neuladen hinter einem Tor beginnt am letzten Haltepunkt, das Tor bleibt offen, Fäden und Fehler bleiben gezählt.
- [x] Garn aus dem Lauf steht nach dem Ergebnis im Lager. Ein zweiter Lauf gibt wieder Fäden, aber keinen Knopf und kein Fundstück ein zweites Mal.
- [x] Mit „Hilf mir rüber“ ist jedes Level ohne eigenen Sprung zu schaffen, die Fragen müssen beantwortet werden.
- [x] Ein Spielstand der Version 3 lädt ohne Verlust. Ein alter Tab überschreibt keinen neuen Stand, er meldet, dass neu geladen werden muss.
- [x] `node tools/platformer/probe.cjs`, `npm run lint`, `npm run build`, `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back

Stand 25.12.2026. Klettern ist als Eventtyp `platformer` fertig, Entscheidungen stehen in [ADR-050](../../../decisions/050-klettern-als-eventtyp.md).

Offen bleibt das erste Kriterium, weil kein echtes Touch-Gerät im Spiel war und das Level mit fünf Toren in der Vorschau nur quer lief, hochkant im normalen Spiel.

**Geprüft:** `probe.cjs`, Lint, Build, PHP-Stil und `tools/m3/run.sh` bestehen auf dem Endstand. Dazu Browserproben im lokalen Edge gegen nachgebildete API-Antworten: Level mit 0, 1, 2 und 5 Toren bis zur Tür (360 × 740 und 844 × 390), Vorschau mit 0, 1 und 5 Toren, Neuladen hinter einem Tor, zweiter Lauf, voller Durchgang nur mit „Hilf mir rüber“, zwei Finger, Tabwechsel, Tastatur, Maus, weniger Bewegung, Laden eines Stands der Version 3 und ein alter Tab gegen einen neueren Stand. Die längeren Durchläufe spielen vorausberechnete Eingaben ab. Beim Zwei-Finger-Fall ist das Loslassen des Sprungfingers als Ereignis nachgestellt. Die Aufgaben aus Phase 4 liefen mit der neuen Fragezeile noch einmal durch.

**Abweichungen und Ergänzungen**

- Die Fragezeile der Aufgaben ist jetzt ein eigener Baustein (`ui/question-strip/`), den Aufgaben und Klettern gemeinsam nutzen.
- Kann diese App einen neueren Spielstand nicht lesen, sagt die Mission das und bietet „Seite neu laden“ an. Vorher stand dort „konnte auf diesem Gerät nicht gespeichert werden“, was nicht stimmte.
- Die Formprüfung liegt schon in `LevelRules.php`, nicht erst ab Phase 8.
- In einer Mission darf höchstens ein Level Knöpfe oder Fundstücke enthalten, weil die Fundstellen je Mission gemerkt werden.
- `lines` und `look` nimmt das Schema an, angezeigt werden sie erst mit Phase 6.

**Risiko:** Am 24.12.2026 um 21:28 lief in diesem Arbeitsbaum ein `deploy.cmd`, das nicht zu dieser Phase gehörte. Damit liegt vermutlich ein ungeprüfter Zwischenstand auf questoria.info. Spielstände können dort schon Version 4 tragen, ein Zurückrollen der App auf den Stand davor könnte sie nicht lesen. Im Zwischenstand fehlen die Korrektur an „Hilf mir rüber“ hinter einem Tor und der Hinweis zum Neuladen.
