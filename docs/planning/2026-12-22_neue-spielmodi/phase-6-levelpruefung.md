# Phase 6 · Jump and Run: Levelprüfung für Autoren

## Kontext

[Kontrakt](README.md#platformer), Sprungtabelle · `A/features/events/platformer/{level,physics}.ts` und `tools/platformer/probe.cjs` · `B/Authoring/{VariantRules,DraftValidator,DraftError,MissionFlow}.php`, T/schemas/v2/, T/`{README,LLM_WORLD_BUILDER_PROMPT}.md`, `docs/conventions/php.md`. Ein Agent sieht sein Level nicht. Ohne diese Prüfung fällt ein unmöglicher Sprung erst dem Spieler auf.

## Umsetzung

- [ ] `B/Authoring/LevelRules.php`, aufgerufen aus `VariantRules::config` bei vorhandenem `level`. Die Formprüfung aus Phase 4 zieht hierher um. Fehler nennen Zeile und Spalte ab 1 im Hinweis, im Pfad die Zeile (`/level/7`).
- [ ] Standplatz ist eine Kachel mit Boden darunter (`#`, `=`, Antwortblock) und zwei freien Kacheln für den Körper. Stachel und geschlossene Schranke sind nicht frei.
- [ ] Wege: gehen zum Nachbarn, fallen neben eine Kante, springen nach der Tabelle für `pace`. Ein Sprung gilt nur, wenn das ganze Rechteck zwischen Absprung und Landung bis zum Scheitel über dem Absprung frei ist. `=` blockiert dabei nicht.
- [ ] Prüfungen in dieser Reihenfolge, die erste verletzte wird gemeldet:
  1. `unreachable_answer`: Vom Auslöser eines Tors ist bei geschlossener Schranke jeder Antwortblock erreichbar.
  2. `unreachable_goal_tile`: Vom Start sind bei offenen Schranken alle Haltepunkte, Auslöser und das Ziel erreichbar.
  3. `level_dead_end`: Von jedem erreichbaren Standplatz führt ein Weg weiter zum Ziel. Der Sturz aus dem Level gilt als Rückweg.
  4. `gate_bypass`: Bei geschlossener Schranke ist hinter ihr nichts erreichbar.
  5. `walker_blocks`: Der Laufbereich eines Hindernisses ist drei bis zehn Kacheln lang, über ihm sind vier Kacheln frei.
- [ ] Warnungen: nicht erreichbares Sammelstück (`unreachable_item`), mehr als 40 Spalten ohne Haltepunkt (`long_section`).
- [ ] Hinweise sagen, was zu tun ist, etwa „Zeile 8, Spalte 24: Die Lücke ist zu breit. Bei langsam höchstens 2 freie Kacheln lassen oder eine Plattform einsetzen.“
- [ ] Sieben Prüflevel: drei gute (flach, mit Höhenwechsel, 160 Spalten mit fünf Toren) und vier kaputte (Lücke zu breit, Antwortblock zu hoch, Sackgasse, Umweg um das Tor). `tools/platformer/probe.cjs` spielt sie mit den Browser-Regeln, ein kleines PHP-Skript daneben prüft sie mit `LevelRules`.
- [ ] `mechanics.json`: kleinstes Level und ein vollständiges mit drei Toren, Hindernis und Ausstattung. `JSON_SCHEMA_REFERENCE.md` und Bauprompt: Zeichentabelle, Sprungtabelle, Vorgehen (Boden, Tore, Haltepunkte, dann Hindernisse und Sammelstücke), Richtwert 60 bis 90 Sekunden Spielzeit.

## Abnahmekriterien

- [ ] Das Level aus dem Kontrakt und alle drei guten Level bestehen und sind in der Probe schaffbar. Alle vier kaputten werden mit dem erwarteten Code und der richtigen Stelle abgelehnt.
- [ ] Ein Level mit 160 Spalten und drei Lernstufen verlängert die Vollprüfung um weniger als eine Sekunde.
- [ ] Ein frischer Agent baut allein aus `get_schema("platformer", 2)` und dem Toolkit ein neues Level, das nach höchstens drei Korrekturen besteht. Eingaben und Fehlversuche stehen im Report-Back.
- [ ] `composer lint` ist grün, `tools/m3/run.sh` besteht.

## Report-Back
