# 5 – Kapitelpfad und Level-Banner

## Kontext

[Vertrag und Abnahme](README.md), [Gestaltung](artifacts/gestaltung.md) samt der Bildvorlage für den Kapitelpfad aus dem Stationsauftrag, [ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md), [Angular](../../../conventions/angular.md), [CSS](../../../conventions/css.md), [PHP](../../../conventions/php.md). Frontendpfade ab `frontend/src/app/`.

Bestand: `features/map/map.ts` baut Marker aus `map.nodes` (Lage aus `tile_id`, `x`, `y`), Zustände aus `progress.rules.ts` (`nodeStates`, freiwillige Orte blockieren nicht) bzw. `progression.rules.ts`, versteckte Szenen aus `missions[id].discovery`, dazu Vorrat, Stadt-Knopf, Weiter-Knopf (`next-step.rules.ts`). `syncRevealedTiles` merkt sich aufgedeckte Kacheln für die Farbrückkehr; das entfällt mit den Kacheln, die Journalaktion `tiles_revealed` und ihr Spielstandfeld bleiben lesbar. `backend/src/Services/ContentReader.php::economy` liefert je Mission unter anderem `eventCount`, `isRated`, `discovery`. Sterne: `services/star.rules.ts`, Anzeige `ui/star-row/` in Karte, Ergebnis und Laufleiste.

## Arbeit und Abnahme

- [x] Knotenfeld `kind` (`level` als Vorgabe, `special`, `boss`, `reward`) in Schema v2, `MapNode`, Prüfung (`backend/src/Authoring/`: `reward` nur mit Mission aus `reward`-Schritten und `optional: true`; höchstens ein `boss` je Gebiet und als letzte Hauptmission) und `JSON_SCHEMA_REFERENCE.md`. Prüfen, dass `ContentReader` das Feld an Spieler ausliefert.
- [x] `ContentReader` ergänzt je Mission `eventTypes` (Typen in Reihenfolge). Typ-Tabelle `features/map/event-icons.ts` ordnet jedem Eintrag aus `EVENT_TYPES` ein Symbol und einen deutschen Namen zu, per Typ vollständig erzwungen. Kein `@switch` über Eventtypen. Symbol eines Knotens: Klettern, falls enthalten, sonst der erste gewertete Typ; `special` zeigt das Symbol des ersten gewerteten Typs, der nicht Klettern ist. Ältere Projektionen ohne `eventTypes` zeigen kein Symbol.
- [x] Anordnung als reine Funktion `services/path-layout.rules.ts`: Hauptmissionen in `map.nodes`-Reihenfolge von links nach rechts im Muster Mitte, unten, Mitte, oben; freiwillige Orte, Truhen, Hinweise und Entdeckungen als Abzweig vom vorhergehenden Hauptknoten auf der Gegenseite. S-Kurven als SVG. `x`, `y` und `tile_id` bleiben ungenutzt.
- [x] `features/map/path-node/` mit allen Knotenarten, Zuständen und Auswahlring nach Gestaltung; Nummer fortlaufend über die Hauptmissionen. Knoten sind Knöpfe mit sprechendem Namen (Art, Name, Trophäen, gesperrt), mit Pfeiltasten erreichbar.
- [x] `features/map/level-banner/`: der aktuelle Knoten ist beim Öffnen gewählt. Drei Zieltexte aus einer reinen Funktion: normal „Schaffe das Level“, „Löse die Hälfte beim ersten Versuch“, „Löse alles beim ersten Versuch“; Fundmodus „Schaffe das Level“, „Finde ein Versteck“, „Finde beide Verstecke“. Ziel 1 zeigt das Erstpaket, darunter das Wiederholungspaket (aus den Vergabepaketen der Welt). Gesperrt mit Begründung wie bisher. Unbewertete Missionen zeigen keine Ziele, nur die Belohnung. Truhe: „Öffnen“ startet ihre Mission, danach „Abgeholt“.
- [x] Sterne werden Trophäen: `ui/star-row` durch `ui/trophy-row` ersetzen (Ergebnis, Laufleiste), Texte mit „Stern“ im Frontend auf „Trophäe“ umstellen. Wertung und Speicherformat unverändert.
- [x] Unten links Weltleiste zur Kapitelauswahl; Weiter-Knopf nur, wenn der nächste Zug nicht auf diesem Pfad liegt (Stadt, Atelier, anderes Kapitel).
- [x] `ui/map-canvas/`, `ui/galaxy-canvas/`, `ui/star-row/` und ungenutzte Kartenlogik löschen; vorher je Verwendung prüfen. `tiles_revealed` im Reducer behalten.
- [x] Typecheck, Lint, Build, PHP-Syntax und -Stil. Fotos bei 844 × 390, 390 × 844, 1280 × 800 neben die Vorlage legen; Probewelt mit allen Knotenarten, gesperrtem und geschafftem Kapitel, Wiederaufnahme eines begonnenen Laufs. `docs/code-map.md` nachziehen.

## Report-Back

Abgeschlossen am 26.12.2026. Kein Deploy.

**Gebaut:** Die Ortskarte ist der Kapitelpfad mit Level-Banner, `kind` und `eventTypes` kommen vom Backend, Sterne heißen Trophäen, Kartenfläche, Galaxie-Canvas und Sternreihe sind gelöscht. Zusätzlich entfiel `features/main-hub/theme-card/` (von nirgends eingebunden, nutzte nur die Kartenmarke).

**Geprüft:** `tools/check.ps1` (PHP-Syntax, PHP-Stil, Angular-Lint, Build) grün. Fotos bei 844 × 390, 390 × 844 und 1280 × 800 neben der Vorlage, gegen eine API-Attrappe mit allen Knotenarten, gesperrtem und geschafftem Kapitel, Pfeiltasten, Start und Wiederaufnahme. Die vier Prüfregeln für Knotenarten mit einem Skript direkt aufgerufen.

**Offen:** echtes Backend, echtes Touchgerät, `validate_draft` mit `kind` über MCP. `map.scss` liegt knapp am Stilbudget des Builds (Warnschwelle 4 kB).

**Abweichungen von der Vorlage:** keine Überspringen-Knöpfe (kein Gegenstück im Spiel), Weltname statt Logo, solange die Welt keines liefert. Die Lage der Abzweige folgt aus der Knotenreihenfolge, dadurch kann eine Linie über zwei Reihen laufen.
