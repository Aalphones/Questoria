# Phase 5 · Klettern als Eventtyp mit 0 bis 5 Fragentoren

## Kontext

[Kontrakt `platformer`](README.md#eventtyp-platformer) und [Checkliste](README.md#checkliste-je-neuem-eventtyp) · Entwurf: „Klettern mit Fragentor“ · A/features/events/platformer/ (Bewegung, steht), A/features/probe/{probe-game,probe-stage,probe-renderer,probe-state}.ts als Vorlage für Schleife, Steuerung und Farbe, A/features/episode/{episode-run,event-type-map,resolve-data}.ts, A/models/event-runtime.types.ts, A/services/{mission-result,world-actions,star.rules}.ts, B/Authoring/{VariantRules,MissionFlow,DataFlow,RoundRules,EconomyCatalog}.php, `tools/platformer/`, [ADR-047](../../decisions/047-platformer-auf-2d-canvas.md), [Urteil über das Probestück](../2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026).

## Umsetzung

- [ ] ADR-050 anlegen. `level.ts` um `!`, `1`, `2`, `3`, `$` und die Schranke erweitern: `gates` mit Auslöser, Antwortblöcken und Spalte der Schranke. Fehler nennen wie bisher Zeile und Spalte. Antwortblöcke tragen wie eine Plattform, die geschlossene Schranke ist fest.
- [ ] `physics.ts`: Zustand um `openGates` und `answerSteps` (stehend auf einem Block, 36 Schritte lösen aus) erweitern, neue Ereignisse `gate_entered`, `gate_answered`, `gate_opened`. Der Auslöser ist Haltepunkt. Vorhandene Messungen in `tools/platformer/probe.cjs` bleiben grün, dazu drei neue: Tor ohne Antwort nicht zu umgehen, falsche Antwort öffnet nicht, richtige öffnet genau einmal.
- [ ] `platformer.ts` mit `platformer-game.ts` (Schleife außerhalb von Angular) nach dem Muster von `probe-game.ts` und `probe-stage.ts`, vorerst mit einfachen Formen in den Farben des Weltkleids. Kein Import aus `features/probe/`; was gebraucht wird, zieht nach `features/events/platformer/` um, und `features/probe/` nutzt es von dort weiter.
- [ ] Bildschirm wie im Entwurf: Pause oben links, Vorrat oben rechts mit den im Lauf gesammelten Fäden, Knöpfen und Fundstücken, unten links zwei Laufknöpfe, unten rechts Sprung, nur bei Berührung. Am Tor erscheint oben mittig die Fragezeile mit Abspiel-Symbol, die Antworten stehen auf den Blöcken im Level.
- [ ] Tastatur: Pfeile oder A und D, Sprung mit Leertaste, Pfeil hoch oder W, Pause mit Escape. Bei `pointercancel`, Fokusverlust und verdecktem Tab alle Eingaben lösen und pausieren.
- [ ] Pausenmenü zusätzlich mit „Hilf mir rüber“ und „Zum letzten Haltepunkt“. Eine Live-Region nennt Frage, Antworten mit Lage und Ergebnis.
- [ ] Zwischenstand über `trackInteraction`: Haltepunkt, offene Tore, erste Wahl je Tor, Fehler, gefundene Fäden und Knöpfe, geöffnete Kästchen. Gesichert bei Haltepunkt, Antwort und Ziel.
- [ ] Ergebnis nach Kontrakt. `loot` rechnet Funde in Rohstoffe um; `mission_completed` in `world-actions.ts` bucht `collected` über `reward.rules.ts` (freier Platz, Rest wird als „Lager voll“ genannt). Es zählen nur Rohstoffe, die `loot` dieses Events nennt, höchstens so viele, wie das Level enthält.
- [ ] Knöpfe und Fundstücke zählen je Mission einmal: `foundButtons` im Spielstand. Weil der Spielstand erst in Phase 9 wächst, hebt schon diese Phase `state.version` auf 4 und `worldProgress.version` auf 3 mit allen drei neuen Feldern, `savegame-codec.ts` liest 2 bis 4. `B/Validators/SavegameValidator.php` nimmt Version 4 mit `worldProgress.version` 3 an, Version 2 und 3 unverändert.
- [ ] `collected_at_least` ist mit diesem Typ erreichbar: Sperre in `EconomyCatalog::goal` nur noch, wenn die Mission kein Klettern mit passendem `loot` enthält.
- [ ] Alle 13 Punkte der Checkliste. Bewertet zählt das Event nur mit mindestens einem Tor: `SCORED_EVENT_TYPES` und `RoundRules::SCORED` bekommen dafür je eine Funktion über Typ und Konfiguration, alle Aufrufer ziehen um.

## Abnahmekriterien

- [ ] Ein Level mit null, eines mit einem und eines mit fünf Toren spielt in der Entwurfsvorschau bis zur Tür, quer und hochkant ab 360 Pixel, mit Finger, Maus und Tastatur.
- [ ] Laufen halten und springen geht gleichzeitig mit zwei Fingern. Nach Tabwechsel läuft keine Eingabe weiter.
- [ ] Neuladen hinter einem Tor beginnt am letzten Haltepunkt, das Tor bleibt offen, Fäden und Fehler bleiben gezählt.
- [ ] Garn aus dem Lauf steht nach dem Ergebnis im Lager. Ein zweiter Lauf gibt wieder Fäden, aber keinen Knopf und kein Fundstück ein zweites Mal.
- [ ] Mit „Hilf mir rüber“ ist jedes Level ohne eigenen Sprung zu schaffen, die Fragen müssen beantwortet werden.
- [ ] Ein Spielstand der Version 3 lädt ohne Verlust. Ein alter Tab überschreibt keinen neuen Stand, er meldet, dass neu geladen werden muss.
- [ ] `node tools/platformer/probe.cjs`, `npm run lint`, `npm run build`, `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back
