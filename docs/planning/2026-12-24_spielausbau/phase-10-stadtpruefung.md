# Phase 10 · Stadtprüfung für Autoren

## Kontext

[Kontrakt Stadt](README.md#stadt) · Ergebnis von Phase 9 (`city.rules.ts`, `tools/city/probe.cjs`) · B/Authoring/{EconomyCatalog,ProgressionValidator,DraftValidator,AssetValidator,DraftGraph}.php, B/Mcp/ (`get_schema`, `get_capabilities`), T/schemas/v2/, `docs/conventions/php.md`. Die Prüfung muss dasselbe Urteil fällen wie der Browser, sonst veröffentlicht ein Autor eine Welt, die niemand beenden kann.

## Umsetzung

- [x] `EconomyCatalog::check` in `B/Authoring/CityRules.php` ergänzen, damit die vorhandene Datei nicht weiter wächst. Geprüft werden:
  - Viertel, Straßen und Wahrzeichen liegen im Raster, überlappen kein Wasser und einander nicht (`overlap`, `outside`).
  - Viertel und Wasser bilden eine zusammenhängende Fläche ohne Loch (`city_gap`). Mindestens ein Viertel ist von Anfang an offen (`no_open_district`).
  - Jedes offene Viertel hat eine Straße oder grenzt an eine (`district_without_road`), wenn ein Gebäude `needs_road` verlangt.
  - Rezepte, `perks` und Ideen verweisen auf Vorhandenes. `power_seconds` verlangt eine passende Kraft in der Welt.
  - Mehrere Baupläne je Gebäude sind erlaubt, aber je Gebäude und Stufe nur einer.
  - Ruinen: Bild und Kosten nur zusammen (`ruin_incomplete`), Lage ganz in einem Viertel, Kosten kleiner als das Lager. Fundstücke zählen nur so oft, wie sie in den Leveln und Belohnungen einmalig vorkommen (`ruin_unaffordable`). Geschlossene Viertel enthalten keine anderen Gebäude.
- [x] `ProgressionValidator`: Schritte `build`, `upgrade` und `wait` berücksichtigen Straße, Bewohner und offenes Viertel. Neue Schritte `order` (Gebäude, Rezept), `idea` (Bauplan) und `restore` (Ruine). Der Beweis setzt die Pflichtgebäude auf freie Felder, die an vorhandene Content-Straßen grenzen. Straßen des Spielers setzt er nie voraus.
- [x] Hinweise in ganzen Sätzen mit Ort und Zahl, etwa „Für die Bäckerei fehlen 4 Bewohner. Vorher ein Haus in den Pflichtweg aufnehmen.“
- [x] Warnungen: Rohstoff ohne Verwendung (`unused_resource`), Idee, deren Preis den gesamten erreichbaren Bestand einer einmaligen Währung übersteigt (`idea_unaffordable`), zwei Stufen eines Gebäudes mit demselben Bild (`same_level_art`).
- [x] Medien: Bilder je Stufe bleiben `level.sprite_asset_id`. `ground_asset_id`, `road_asset_id`, `atelier_asset_id` und Musik in die Rollenprüfung aufnehmen.
- [x] Gemeinsame Prüffälle: `tools/city/cases/*.json` mit erwartetem Urteil, gelesen von der Browserprobe aus Phase 9 und einem PHP-Skript daneben.
- [x] Referenz und zwei Beispiele: kleinste Stadt (ein Viertel, ein Haus) und vollständige Stadt (drei Viertel, Wasser, Aufträge, Ideen, zwei Ruinen).

## Abnahmekriterien

- [x] Browser und Server urteilen über alle Fälle gleich.
- [x] Je ein Fall scheitert an Bewohnern, Straße, Garn, geschlossenem Viertel, fehlenden Fundstücken und Lagergröße, mit Ort und Grund.
- [x] Die Vollprüfung der großen Beispielstadt dauert lokal unter drei Sekunden.
- [x] Bestehende Entwürfe mit Basis prüfen ohne neuen Fehler. `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back

Stand 25.12.2026. `validate_draft` spielt Städte mit denselben Regeln durch wie der Browser und nennt bei jeder Absage Gebäude, Ort und fehlende Menge. Bestehende Welten prüfen unverändert. Es gibt keinen neuen Endpunkt und keine Migration.

**Geprüft:**

- `php tools/city/check-cases.php` und `node tools/city/probe.cjs`: 42 gemeinsame Fälle in `tools/city/cases/`, alle wie erwartet. 29 davon spielt auch der Browser und scheitert am selben Schritt aus demselben Grund. Die übrigen 13 betreffen nur den Aufbau der Stadt, dafür hat der Browser keine Regel.
- 1500 zufällig veränderte Pflichtwege: Browser und Server scheitern jedes Mal am selben Schritt oder kommen beide durch.
- Dauer: vollständige Beispielstadt 17 ms, größte erlaubte Stadt (Raster 700 × 1000, 400 Straßen, 200 Wasserflächen) 106 ms.
- Beide Beispiele gehen über die echten MCP-Werkzeuge in einer Wegwerf-Datenbank ohne Blocker durch die Vollprüfung.
- `tools/m3/run.sh` besteht, die Berichte von Signalhafen und Wolkengarten enthalten keine neue Meldung. `tools/check.ps1` (mit `composer lint`) und die Kletterproben bestehen.

**Abweichungen von der Checkliste:**

- Straßen dürfen einander kreuzen und durchs Umland laufen, Wasserflächen einander überlappen. Beides stört im Spiel nicht.
- `district_without_road` gilt nur für Viertel mit `requires: true`. Später geöffnete Viertel prüft der Pflichtweg, sobald er dort baut.
- `power_seconds` verlangt keine Kraft, sondern ein Kästchen mit Zeitlimit im Level (`missing_helper`). Schirm und Laterne halten für immer.
- Schritte heißen `{order, recipe}`, `{idea}` und `{restore}`. Nur Ideen und Ruinen dürfen im Weg einmalige Fundstücke kosten.

**Über die Checkliste hinaus:**

- Warnung `scarce_currency`: Der Weg gibt Fundstücke aus, die nicht für alle Ideen und Ruinen reichen. Wer vorher anderes kauft, käme nicht weiter.
- Warnungen `order_not_ready`, `road_without_city`, `unreachable_idea` und `unreachable_district`.
- Listen in `base.city` haben Obergrenzen (32 Viertel, 200 Wasserflächen, 400 Straßen, 60 Wahrzeichen).

**Nicht geprüft:** das ausgelieferte Backend und MariaDB. Kein Deploy durch diese Station.
