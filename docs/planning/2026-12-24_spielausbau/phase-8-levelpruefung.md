# Phase 8 · Levelprüfung für Autoren

## Kontext

[Kontrakt `platformer`](README.md#eventtyp-platformer) · A/features/events/platformer/{level,physics,skills}.ts, `tools/platformer/{probe,explore,rules}.cjs`, B/Authoring/{VariantRules,DraftValidator,DraftError,MissionFlow}.php, T/schemas/v2/, T/{README,LLM_WORLD_BUILDER_PROMPT}.md, `docs/conventions/php.md`. Ein Agent sieht sein Level nicht. Ohne diese Prüfung fällt ein unmöglicher Sprung erst dem Spieler auf.

Im Browser gemessene weiteste Lücken bei einem Ziel 0, 1, 2 und 3 Kacheln höher: 5, 5, 4 und 3. Erlaubt werden 4, 4, 3 und 2, für den Weg zum Ziel höchstens 3. Mit Schirm (`glide`) misst `explore.cjs` 11 auf gleicher Höhe; erlaubt werden 8, 8, 7 und 6.

## Umsetzung

- [x] `B/Authoring/LevelRules.php`, aufgerufen aus `VariantRules::config`. Die Formprüfung aus Phase 5 zieht hierher um. Fehler nennen Zeile und Spalte ab 1 im Hinweis, im Pfad die Zeile (`/level/7`).
- [x] Standplatz ist eine Kachel mit tragendem Boden darunter und zwei freien Kacheln für den Körper. Alle Zeichen aus `parseLevel` sind einzeln eingeordnet, auch Federn, bröckelnde und bewegliche Teile. Unbekanntes Zeichen ist ein Fehler.
- [x] Wege: gehen, fallen, klettern an Wänden und Leitern, springen nach der Tabelle, federn. Ein Sprung gilt nur, wenn das Rechteck zwischen Absprung und Landung bis zum Scheitel frei ist.
- [x] Kräfte: Verlangt die Mission per `requires` ein Ding mit `power`, gilt das Level mit dieser Kraft, sonst ohne. `EventContext` und Prüfung benutzen dieselbe Regel.
- [x] Prüfungen in dieser Reihenfolge, die erste verletzte wird gemeldet:
  1. `unreachable_answer`: Vom Tor ist bei geschlossener Schranke jeder Antwortblock erreichbar.
  2. `unreachable_goal_tile`: Vom Start sind bei offenen Schranken alle Haltepunkte, Tore und die Tür erreichbar.
  3. `level_dead_end`: Von jedem erreichbaren Standplatz führt ein Weg weiter zur Tür. Ein Sturz aus dem Level gilt als Rückweg.
  4. `gate_bypass`: Bei geschlossener Schranke ist hinter ihr nichts erreichbar.
  5. `loot_mismatch`: Fäden, Knöpfe oder Fundstücke im Level ohne Eintrag in `loot`, oder umgekehrt.
- [x] Warnungen: nicht erreichbarer Faden, Knopf oder nicht erreichbares Fundstück (`unreachable_item`), mehr als 40 Spalten ohne Haltepunkt (`long_section`), `lines` hinter der Tür (`unused_line`).
- [x] Hinweise sagen, was zu tun ist, etwa „Zeile 8, Spalte 24: Die Lücke ist zu breit. Höchstens 3 freie Kacheln lassen oder eine Plattform einsetzen.“
- [x] Acht Prüflevel unter `tools/platformer/levels/`: vier gute (flach ohne Tor, mit Höhenwechsel, 160 Spalten mit fünf Toren, nur mit Schirm) und vier kaputte (Lücke zu breit, Antwortblock zu hoch, Sackgasse, Umweg um das Tor). `probe.cjs` spielt sie mit den Browser-Regeln, ein kleines PHP-Skript daneben prüft sie mit `LevelRules`.
- [x] `ProgressionValidator` rechnet mit dem Garn, das im Level erreichbar ist, als Höchstertrag je Lauf. `collected_at_least` über diesem Höchstertrag ist ein Fehler.
- [x] `get_schema("platformer", 2)`, `mechanics.json`, Referenz und Bauprompt: Zeichentabelle, Sprungtabelle, Vorgehen (Boden, Tore, Haltepunkte, Fäden, dann Hindernisse), Richtwert 60 bis 90 Sekunden Spielzeit.

## Abnahmekriterien

- [x] Browserprobe und Serverprüfung urteilen über alle acht Prüflevel gleich, die kaputten mit erwartetem Code und richtiger Stelle.
- [x] Ein Level mit 160 Spalten und drei Lernstufen verlängert die Vollprüfung um weniger als eine Sekunde.
- [x] Drei Level, nur nach `get_schema` und Toolkit geschrieben, bestehen nach höchstens drei Korrekturen und sind in der Probe schaffbar. Eingaben und Fehlversuche stehen im Report-Back.
- [x] `composer lint` ist grün, `tools/m3/run.sh` besteht.

## Report-Back

Stand 25.12.2026. Der Server lehnt unschaffbare Kletterlevel in der Vollprüfung ab, nennt Zeile und Spalte und sagt, was zu ändern ist. Jede Fassung einer Mission wird einzeln geprüft.

**Geprüft:**

- Browserprobe und Server urteilen über alle acht Prüflevel gleich, die vier kaputten mit erwartetem Code und derselben Stelle.
- 110 Zufallslevel auf beiden Seiten: Der Server ließ nichts durch, was im Browser unschaffbar ist. Ein erster Lauf mit 120 Leveln hatte zwei solche Fälle, beide behoben. Rund jedes fünfte Level lehnt der Server ab, obwohl es mit genauem Timing ginge.
- Ganze Welt durch `validate_draft`: Eine gute besteht. Abgelehnt werden alle vier kaputten Level, ein nötiger, aber nicht oder nur in `any` verlangter Schirm, ein Sammelziel über dem Höchstertrag, Fäden ohne `loot` und ein Nachweis mit unerreichbarem Garn.
- 160 Spalten, drei Lernstufen und zwei mögliche Kräfte: Die ganze Vollprüfung dauert 0,35 Sekunden, neben anderen Läufen 0,64.
- `tools/check.ps1` (mit `composer lint`), `node tools/platformer/probe.cjs` und `tools/m3/run.sh` bestehen. Das Beispiel von M3 enthält kein Kletterlevel, es belegt nur, dass alte Welten weiter durchgehen.

**Drei Level nach Referenz und Vorgehen:**

| Level | Eingabe | Fehlversuche | Browserprobe |
|---|---|---|---|
| Dachgarten | 118 × 16, zwei Tore, ohne Kraft, Markise, Kiste, Schnittling | keiner | schaffbar |
| Nachtbibliothek | 110 × 15, zwei Tore, Laterne verlangt, Leuchtflächen `l` und `L` | einer: `unreachable_goal_tile`, Zeile 11, Spalte 52. Die `L`-Flächen lagen zu weit vom Schnittling. Lücke von 10 auf 7 Kacheln verkürzt, Flächen näher gesetzt | schaffbar |
| Windmühle | 128 × 24, zwei Tore, Schirm verlangt, Aufwind, Lücke von 12 Kacheln | keiner | schaffbar |

Der Fehlversuch zeigte eine Lücke in der Referenz: Wie weit das Licht eines Schnittlings reicht, stand nirgends. Referenz, `get_schema` und der Hinweis der Prüfung nennen es jetzt. Geschrieben hat die Level dieselbe Sitzung, die auch die Prüfung gebaut hat. Ob ein fremder Agent genauso gut durchkommt, zeigt erst das Nachtatelier.

**Abweichungen vom Plan:**

- Die Erreichbarkeit steht in `LevelRoutes.php`, `LevelGraph.php` und `LevelReach.php`, `LevelRules.php` bleibt bei der Form. Aufgerufen wird sie je Mission statt aus `VariantRules::config`, weil erst die Mission sagt, welche Kräfte gelten. Ein Level, das keine Mission benutzt, bekommt nur die Formprüfung.
- Wände und Leitern zum Klettern gibt es im Spiel nicht. Geprüft wird stattdessen der Aufwind.
- Mit Schirm sind 8, 6, 4 und 2 Kacheln erlaubt statt 8, 8, 7 und 6. Die Figur schafft im Browser nur 11, 9, 6 und 4.
- Kräfte gelten auch dann als verlangt, wenn das Gebiet der Mission sie verlangt. Zusätzlich prüft der Server mit jeder Kraft, die ein Spieler schon haben kann. Sonst könnte der Schirm jemanden festsetzen oder am Tor vorbeiführen.
- `gate_bypass` prüft die Schranke so, wie sie gezeichnet ist. Das Spiel sperrt ohnehin die ganze Spalte.
- `unreachable_item` kommt je Level einmal und zählt die Stellen auf, statt für jeden Faden einzeln.

**Risiko:**

- Die Sprungweiten stehen in `physics.ts` und `LevelReach.php`. Wer das Laufgefühl ändert, muss beide nachziehen und die Prüflevel laufen lassen.
- Sehr dichte Level (160 × 40 mit Kisten und beiden Kräften) brauchen rund 0,45 Sekunden je Fassung, bei drei Fassungen also mehr als eine Sekunde.
- Meldet die Vollprüfung später noch einen Fehler, fehlen Hinweise wie `unreachable_item` in dieser Antwort. Sie kommen, sobald der Fehler behoben ist.
- Mit Leuchtflächen `L` braucht die Browserprobe gut vier Minuten je Level, weil sie auf den Schnittling warten muss.
