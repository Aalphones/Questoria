# Phase 10 · Stadtprüfung für Autoren

## Kontext

[Kontrakt Stadt](README.md#stadt) · Ergebnis von Phase 9 (`city.rules.ts`, `tools/city/probe.cjs`) · B/Authoring/{EconomyCatalog,ProgressionValidator,DraftValidator,AssetValidator,DraftGraph}.php, B/Mcp/ (`get_schema`, `get_capabilities`), T/schemas/v2/, `docs/conventions/php.md`. Die Prüfung muss dasselbe Urteil fällen wie der Browser, sonst veröffentlicht ein Autor eine Welt, die niemand beenden kann.

## Umsetzung

- [ ] `EconomyCatalog::check` in `B/Authoring/CityRules.php` ergänzen, damit die vorhandene Datei nicht weiter wächst. Geprüft werden:
  - Viertel, Straßen und Wahrzeichen liegen im Raster, überlappen kein Wasser und einander nicht (`overlap`, `outside`).
  - Viertel und Wasser bilden eine zusammenhängende Fläche ohne Loch (`city_gap`). Mindestens ein Viertel ist von Anfang an offen (`no_open_district`).
  - Jedes offene Viertel hat eine Straße oder grenzt an eine (`district_without_road`), wenn ein Gebäude `needs_road` verlangt.
  - Rezepte, `perks` und Ideen verweisen auf Vorhandenes. `power_seconds` verlangt eine passende Kraft in der Welt.
  - Mehrere Baupläne je Gebäude sind erlaubt, aber je Gebäude und Stufe nur einer.
  - Ruinen: Bild und Kosten nur zusammen (`ruin_incomplete`), Lage ganz in einem Viertel, Kosten kleiner als das Lager. Fundstücke zählen nur so oft, wie sie in den Leveln und Belohnungen einmalig vorkommen (`ruin_unaffordable`). Geschlossene Viertel enthalten keine anderen Gebäude.
- [ ] `ProgressionValidator`: Schritte `build`, `upgrade` und `wait` berücksichtigen Straße, Bewohner und offenes Viertel. Neue Schritte `order` (Gebäude, Rezept), `idea` (Bauplan) und `restore` (Ruine). Der Beweis setzt die Pflichtgebäude auf freie Felder, die an vorhandene Content-Straßen grenzen. Straßen des Spielers setzt er nie voraus.
- [ ] Hinweise in ganzen Sätzen mit Ort und Zahl, etwa „Für die Bäckerei fehlen 4 Bewohner. Vorher ein Haus in den Pflichtweg aufnehmen.“
- [ ] Warnungen: Rohstoff ohne Verwendung (`unused_resource`), Idee, deren Preis den gesamten erreichbaren Bestand einer einmaligen Währung übersteigt (`idea_unaffordable`), zwei Stufen eines Gebäudes mit demselben Bild (`same_level_art`).
- [ ] Medien: Bilder je Stufe bleiben `level.sprite_asset_id`. `ground_asset_id`, `road_asset_id`, `atelier_asset_id` und Musik in die Rollenprüfung aufnehmen.
- [ ] Gemeinsame Prüffälle: `tools/city/cases/*.json` mit erwartetem Urteil, gelesen von der Browserprobe aus Phase 9 und einem PHP-Skript daneben.
- [ ] Referenz und zwei Beispiele: kleinste Stadt (ein Viertel, ein Haus) und vollständige Stadt (drei Viertel, Wasser, Aufträge, Ideen, zwei Ruinen).

## Abnahmekriterien

- [ ] Browser und Server urteilen über alle Fälle gleich.
- [ ] Je ein Fall scheitert an Bewohnern, Straße, Garn, geschlossenem Viertel, fehlenden Fundstücken und Lagergröße, mit Ort und Grund.
- [ ] Die Vollprüfung der großen Beispielstadt dauert lokal unter drei Sekunden.
- [ ] Bestehende Entwürfe mit Basis prüfen ohne neuen Fehler. `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back
