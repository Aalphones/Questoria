# Phase 8 · Levelprüfung für Autoren

## Kontext

[Kontrakt `platformer`](README.md#eventtyp-platformer) · A/features/events/platformer/{level,physics,skills}.ts, `tools/platformer/{probe,explore,rules}.cjs`, B/Authoring/{VariantRules,DraftValidator,DraftError,MissionFlow}.php, T/schemas/v2/, T/{README,LLM_WORLD_BUILDER_PROMPT}.md, `docs/conventions/php.md`. Ein Agent sieht sein Level nicht. Ohne diese Prüfung fällt ein unmöglicher Sprung erst dem Spieler auf.

Im Browser gemessene weiteste Lücken bei einem Ziel 0, 1, 2 und 3 Kacheln höher: 5, 5, 4 und 3. Erlaubt werden 4, 4, 3 und 2, für den Weg zum Ziel höchstens 3. Mit Schirm (`glide`) misst `explore.cjs` 11 auf gleicher Höhe; erlaubt werden 8, 8, 7 und 6.

## Umsetzung

- [ ] `B/Authoring/LevelRules.php`, aufgerufen aus `VariantRules::config`. Die Formprüfung aus Phase 5 zieht hierher um. Fehler nennen Zeile und Spalte ab 1 im Hinweis, im Pfad die Zeile (`/level/7`).
- [ ] Standplatz ist eine Kachel mit tragendem Boden darunter und zwei freien Kacheln für den Körper. Alle Zeichen aus `parseLevel` sind einzeln eingeordnet, auch Federn, bröckelnde und bewegliche Teile. Unbekanntes Zeichen ist ein Fehler.
- [ ] Wege: gehen, fallen, klettern an Wänden und Leitern, springen nach der Tabelle, federn. Ein Sprung gilt nur, wenn das Rechteck zwischen Absprung und Landung bis zum Scheitel frei ist.
- [ ] Kräfte: Verlangt die Mission per `requires` ein Ding mit `power`, gilt das Level mit dieser Kraft, sonst ohne. `EventContext` und Prüfung benutzen dieselbe Regel.
- [ ] Prüfungen in dieser Reihenfolge, die erste verletzte wird gemeldet:
  1. `unreachable_answer`: Vom Tor ist bei geschlossener Schranke jeder Antwortblock erreichbar.
  2. `unreachable_goal_tile`: Vom Start sind bei offenen Schranken alle Haltepunkte, Tore und die Tür erreichbar.
  3. `level_dead_end`: Von jedem erreichbaren Standplatz führt ein Weg weiter zur Tür. Ein Sturz aus dem Level gilt als Rückweg.
  4. `gate_bypass`: Bei geschlossener Schranke ist hinter ihr nichts erreichbar.
  5. `loot_mismatch`: Fäden, Knöpfe oder Fundstücke im Level ohne Eintrag in `loot`, oder umgekehrt.
- [ ] Warnungen: nicht erreichbarer Faden, Knopf oder nicht erreichbares Fundstück (`unreachable_item`), mehr als 40 Spalten ohne Haltepunkt (`long_section`), `lines` hinter der Tür (`unused_line`).
- [ ] Hinweise sagen, was zu tun ist, etwa „Zeile 8, Spalte 24: Die Lücke ist zu breit. Höchstens 3 freie Kacheln lassen oder eine Plattform einsetzen.“
- [ ] Acht Prüflevel unter `tools/platformer/levels/`: vier gute (flach ohne Tor, mit Höhenwechsel, 160 Spalten mit fünf Toren, nur mit Schirm) und vier kaputte (Lücke zu breit, Antwortblock zu hoch, Sackgasse, Umweg um das Tor). `probe.cjs` spielt sie mit den Browser-Regeln, ein kleines PHP-Skript daneben prüft sie mit `LevelRules`.
- [ ] `ProgressionValidator` rechnet mit dem Garn, das im Level erreichbar ist, als Höchstertrag je Lauf. `collected_at_least` über diesem Höchstertrag ist ein Fehler.
- [ ] `get_schema("platformer", 2)`, `mechanics.json`, Referenz und Bauprompt: Zeichentabelle, Sprungtabelle, Vorgehen (Boden, Tore, Haltepunkte, Fäden, dann Hindernisse), Richtwert 60 bis 90 Sekunden Spielzeit.

## Abnahmekriterien

- [ ] Browserprobe und Serverprüfung urteilen über alle acht Prüflevel gleich, die kaputten mit erwartetem Code und richtiger Stelle.
- [ ] Ein Level mit 160 Spalten und drei Lernstufen verlängert die Vollprüfung um weniger als eine Sekunde.
- [ ] Drei Level, nur nach `get_schema` und Toolkit geschrieben, bestehen nach höchstens drei Korrekturen und sind in der Probe schaffbar. Eingaben und Fehlversuche stehen im Report-Back.
- [ ] `composer lint` ist grün, `tools/m3/run.sh` besteht.

## Report-Back
