# Phase 6 · Dynamische Belohnungen, Bildebenen und Abschluss

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../../conventions/) · M3-Quittungen, `frontend/src/app/features/events/reward/`, `features/episode/episode-run.ts`, geschützte Medienauslieferung, Präsentation aus Phase 3 und Beispiele aus Phase 5. Die bisherigen Karten bleiben fertige Bilder. Beide Erweiterungen haben SOLL-Priorität.

## Umsetzung

- [x] Statische und dynamische Vergaben aus der freigegebenen Auswahl pro Runde oder einmal nach Abschluss ermöglichen. Optional bereits erworbene IDs vor der Auswahl ausschließen. Bei erschöpfter Menge ohne erneute Vergabe abschließen. Auswahl vor Anzeige festhalten, in Phase 4 validierte Grenzen und Quittungen wiederverwenden. Rundengewinne sichtbar vormerken und nur beim erfolgreichen Missionsabschluss gemeinsam buchen. Freispiel über bewussten Abschluss beenden. Keine zweite Inventarverwaltung.
- [x] Transparente Bildreferenzen als Präsentationsvariante layered_image übereinander anzeigen. Gemeinsame responsive Bezugsfläche, relative Position, Skalierung, Deckkraft und z_index festlegen. Bei Gleichstand Listenreihenfolge verwenden. Nur zugängliche Assets im selben Release zulassen. Keine neue Kartengenerierung.
- [x] Beide Erweiterungen durch Schema, MCP, Validierung, Dokumentation und Beispiele führen. Mit identischen Eingaben auf unterschiedlichen Bildschirmgrößen sowie bei Wiederaufnahme prüfen. Bei technischem Hindernis die jeweils andere Erweiterung unabhängig abschließen.
- [x] Abschlussbericht mit Funktionsumfang, begründeten Architekturentscheidungen, neuen und geänderten Event- und Contenttypen, Datenmodell, MCP-Änderungen, Migrationsbedarf, vollständigen Beispielkonfigurationen, Prüfungen und Ergebnissen, Einschränkungen und Restpunkten verfassen. Je Anforderung Umsetzung und Prüfstatus getrennt kennzeichnen. Manuelle Nachweise und ausgelassene Automatisierung explizit ausweisen.

## Abnahmekriterien

- [x] Gleiche Eingaben ergeben dieselbe Ebenenfolge und dieselbe Vergabe. Wiederholung nach Verbindungsabbruch und Wechsel der Bildschirmgröße ändern den Bestand nicht.
- [x] Abschlussbericht und M3-Abnahmestand sind konsistent. Blockaden, Teilumsetzungen und ungeprüfte Fälle sind erkennbar. Keine Welt wurde veröffentlicht.

## Report-Back

Stand: beide Erweiterungen sind lokal umgesetzt. Nichts wurde veröffentlicht, ausgeliefert oder gepusht. Umsetzung und Prüfstatus stehen je Anforderung getrennt in der Tabelle unten.

### Funktionsumfang

**Vergaben.** Der `reward`-Schritt nennt genau eine Vergabeart: `card_id` (wie bisher, fest oder per `$bind`), neu `reward_id` (Belohnungspaket) oder `choice` (freigegebene Auswahl aus `card_ids` und `reward_ids`, zusammen 1 bis 50, `pick: random|listed`, `exclude_owned`). Im `rounds`-Abschnitt vergibt der Schritt je Runde, danach einmal beim Abschluss. Der Browser wählt aus dem Startwert des Laufs, sichert die Wahl vor der Anzeige im Schrittzustand, merkt sichtbar vor und bucht erst beim erfolgreichen Abschluss alle Gewinne gemeinsam. Eine erschöpfte Menge schließt den Schritt ohne Vergabe ab („Diesmal gibt es nichts Neues“). Namen und Bilder kommen aus dem Katalog (`rules.labels`), das gilt auch für die Ergebnisansicht der Gewinne. Freispiel endet über den bestehenden bewussten Abschluss („Freispiel beenden“).

**Bildebenen.** `reveal` kennt `layout: "layered_image"` mit `layers` (1 bis 12) und `aspect_ratio` (0,5 bis 3, Standard 16:9). Je Ebene `image` (`$asset` der Rollen sprite, illustration, prop, answer, background), `x`/`y` (Mitte in Prozent der Fläche), `scale` (Breite als Anteil der Fläche), `opacity`, `z_index`, `label`. Bei Gleichstand gilt die Listenreihenfolge.

### Architekturentscheidungen

Begründung und Grenzen in [ADR-040](../../../decisions/040-dynamische-vergaben-und-bildebenen.md). Kurz: Zeitpunkt folgt der Position des Schritts (kein zweiter Zeitgeber). Der Reducer prüft Zulässigkeit der gesicherten Wahl statt sie nachzurechnen, weil sich der Bestand nach einem Konflikt geändert haben kann. Bildebenen sind eine Variante von `reveal`, kein neuer Eventtyp. Die Fläche hat ein festes Seitenverhältnis und skaliert, Position und Breite sind Prozentwerte (Critical Rule 7 sinngemäß), deshalb dieselbe Anordnung auf jeder Bildschirmgröße.

### Event- und Contenttypen, Datenmodell, MCP

- Eventtypen: keine neuen. `reward` (Felder `reward_id`, `choice`) und `reveal` (Layout `layered_image`, Felder `layers`, `aspect_ratio`) erweitert.
- Schema v2 (`content.schema.json`, `catalog.json`): `reward_config`, Mission-Inline-Reward, `reward_choice`, `presentation_layer`, `presentation_face` mit Bedingung (`layered_image` verlangt `layers` und erlaubt keine `items`, sonst verlangt es `items` und erlaubt weder `layers` noch `aspect_ratio`).
- Datenmodell: Schrittzustand im Spielstand (`StepState`) bekommt das optionale Feld `award` (`null` = Auswahl erschöpft, fehlt = noch nicht gewählt). `economy.mission.*.awards` kennt die Formen `{kind:'reward', id}`, `{$bind, kind}` und `{choice}`. Die Vergabestellen kommen aus `ContentReader::award`.
- MCP: `get_schema("reward", 2)` und `get_schema("reveal", 2)` liefern die neuen Felder aus Schema und Prüfcode und je ein drittes Beispiel (`choice`, `layered`). Neue Prüfcodes: `missing_reward`, `invalid_count`, `duplicate` (Auswahl), `invalid_asset` für Ebenenmedien (Rolle, Welt, Release).
- Migration: keine Datenbankmigration, keine Spielstandmigration. Alte Spielstände ohne `award` laden unverändert, Welten der Version 1 und bestehende Releases bleiben bytegleich.

### Beispielkonfigurationen (vollständig in `data/_authoring/schemas/v2/mechanics.json`)

`reward` · `choice`: Ressource `@holz` (kind `resource`, `icon_asset_id`, `capacity`), Paket `@nachschub` (kind `reward`, `package.name`, `package.resources`), dann Mission mit `{"type": "reward", "config": {"choice": {"card_ids": ["kompass"], "reward_ids": ["@nachschub"], "pick": "random", "exclude_owned": true}}}`.

`reveal` · `layered`: `{"type": "reveal", "config": {"trigger": "automatic", "visible": {"layout": "layered_image", "aspect_ratio": 1.5, "frame": true, "button": "Weiter", "layers": [{"image": {"$asset": {"role": "answer", "id": "karte.png"}}, "z_index": 0, "label": "Seekarte"}, {"image": {"$asset": {"role": "answer", "id": "planet.png"}}, "x": 70, "y": 35, "scale": 0.4, "opacity": 0.9, "z_index": 2}, {"image": {"$asset": {"role": "answer", "id": "punkt.png"}}, "x": 30, "y": 60, "scale": 0.15, "z_index": 1}]}}}`.

### Prüfungen und Ergebnisse

Alle Läufe lokal. Die Skripte liegen im Scratchpad der Session, nicht im Repository (Projektstandard: keine Testinfrastruktur).

| Anforderung | Umsetzung | Prüfstatus |
|---|---|---|
| Statische und dynamische Vergabe aus Auswahl, je Runde oder einmal | umgesetzt | Node mit echter Laufzeit (`EpisodeRun`, `RunStoreService`, `WorldActions`): drei Karten je Runde, vierte Runde erschöpft, Abschluss bucht drei Karten gemeinsam. Auswahl `listed` mit Karte und Paketen, Paket aus Auswahl plus feste Vergaben, Gewinne mit Namen („Sammelkarte · Kompass“). 33 Prüfungen ohne Fehler |
| Vorhandene Vergaben ausschließen, Menge erschöpft | umgesetzt | Node: Bestand zwei Karten → nur die dritte. Bestand komplett → Abschluss ohne Vergabe, keine Vormerkung |
| Auswahl vor Anzeige festhalten, Wiederholung und Wiederaufnahme | umgesetzt | Node: gleicher Lauf ergibt gleiche Vergabe, ebenso mit Neuladen vor jedem Schritt und Doppelaufrufen. Doppelter Abschluss bucht einmal. Zweites Gerät ändert den Bestand nicht |
| Grenzen und Quittungen aus Phase 4 wiederverwendet | umgesetzt | Node: Reducer lehnt ab: Karte außerhalb der Auswahl, Paket statt Karte, `null` bei vorhandenen Kandidaten, Abschluss ohne gesicherte Wahl, andere Karte als gewählt, Abschluss ohne Vergabe trotz Wahl. Gesicherte Wahl wird angenommen |
| Freispiel über bewussten Abschluss | umgesetzt (bestehender Mechanismus, `proceed(true)`) | Nur am Code gelesen (`episode-run.ts`), mit Vergaben **nicht** gespielt |
| `layered_image` mit Position, Skalierung, Deckkraft, `z_index` | umgesetzt | Node: Reihenfolge `z_index`, bei Gleichstand Liste. Prozentwerte, Standardwerte, Seitenverhältnis. Ablehnungen: Ebenen ohne Layout, Layout ohne Ebenen, Felder neben Ebenen, kein `$asset`, Rolle voice, Deckkraft über 1, 13 Ebenen |
| Nur zugängliche Assets im selben Release | umgesetzt (vorhandene Medienprüfung) | PHP gegen Wegwerf-MySQL: fremdes und unbekanntes Medium → `invalid_asset`, falsche Rolle → `invalid_asset` |
| Schema, MCP, Validierung, Dokumentation, Beispiele | umgesetzt | PHP-Rundlauf (48 bestandene Prüfungen, 0 Fehler): alle Beispiele (zwölf Eventtypen, Pool, Mission, dazu `choice` und `layered`) per `apply_changes` angelegt, `validate_draft` full ohne Blocker und ohne `limited_coverage`. 24 Fehlerfälle mit erwartetem Code und Pfad (unbekannte Karte und Paket, Duplikat, leere Auswahl, über 50 Kandidaten, zwei Vergabearten, falscher `pick`, Ebenenwerte außerhalb, 13 Ebenen, `aspect_ratio` ohne Layout) |
| Gleiche Anordnung auf unterschiedlichen Bildschirmgrößen | umgesetzt (Prozentwerte, Fläche mit `aspect-ratio`) | Nur die Anordnungsberechnung ist belegt. **Nicht** im Browser angesehen, keine Bildschirmgrößen verglichen, kein Tablet |
| Anzeige der Vergabe (Komponente `reward`) | umgesetzt | Typprüfung, Lint und Build. **Nicht** im Browser gesehen |
| Abschlussbericht | dieser Abschnitt | – |

`tools/check.ps1` (PHP-Syntax, PHP-Stil, Angular-Lint, Angular-Build) endete nach dem letzten Codeedit mit Exit 0. Kein Push, kein Deploy, keine Welt veröffentlicht.

### Einschränkungen und Restpunkte

- Browserlauf der Vergabeanzeige und des Bildstapels (Hoch-/Querformat, Telefon, Tablet, reduzierte Bewegung, Vorlesen der Ebenenbeschriftungen) steht aus, Phase 16 hat den Eintrag in `FINDINGS.md`.
- Ein veränderter Client kann innerhalb einer Auswahl die Vergabe wählen (siehe ADR-040). Außerhalb der Auswahl wird jede Vormerkung abgelehnt.
- Lange Freispiele lassen Vormerkungen bis zur Speichergrenze wachsen (bestehender Befund aus Phase 16).
- Die Vollprüfung rechnet den Bestand nicht durch. Eine Auswahl, die jemand schon ganz besitzt, zeigt sich erst im Spiel.
- `DefinitionSchema` übersah ein leeres `choice`. Behoben, die Schemalücke für weitere `anyOf` mit reinem `required` steht in `FINDINGS.md` (Phase 18).
