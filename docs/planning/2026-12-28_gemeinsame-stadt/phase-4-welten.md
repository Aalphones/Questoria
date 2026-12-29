# Phase 4: Mehrere Welten in einer Stadt

## Kontext

Lesen: README (Kontrakt), `city-share.rules.ts` und `city-scene.service.ts` aus Phase 1 und 2, `services/content.service.ts` (`getInstalledThemes`, `openWorld`, `loadRules`), `services/base-view.rules.ts` (`BUILDING_GROUPS`, `groupOf`), `features/base/city/` bzw. `features/city/`-Zeichner, `docs/decisions/060`, `data/_authoring/schemas/v2/content.schema.json` (Gebäude, Stadt), `backend/src/Authoring/CityRules.php`.

## Abnahmekriterien

- Die Szene enthält alle zugänglichen Welten mit `base`. Fehlen die Regeln einer Welt (offline, ohne Cache), erscheint ihr Land grau mit ihrem Namen, und Stadtzüge auf fremdem Land bleiben gesperrt.
- Der Baukatalog führt die Gebäude aller Welten; „Welt“ filtert, gleichnamige Rohstoffe bleiben getrennt. Ein Bau bucht in der Herkunftswelt ab, wo immer er steht. Straßen, Parzellenkauf und Ruinen gehören der Welt des Lands.
- Filter hinter „Suchen“: Text (Name, Beschreibung, Art, Rohstoffname), Welt, Stil, Größe (1×1, 2×2, größer), Höhe (flach, hoch), freigeschaltet, nur baubar, nur bezahlbar, schon gebaut; Sortierung nach Name, Größe, Art, Preis eines gewählten Rohstoffs oder zuletzt freigeschaltet; „Zurücksetzen“ und Trefferzahl. Die Filter bleiben beim Wechsel zwischen Karte und Katalog erhalten. 120 Einträge scrollen flüssig.
- Ein Viertel einer anderen Welt zeigt Name, Welt, Boden, Ruinen, Bedingungen, Kosten und „Material holen“, das in diese Welt führt.
- „Ansicht“ listet die Viertel nach Welt; Antippen rückt das Viertel in die Mitte.
- Lager-Fenster gruppiert die Rohstoffe je Welt.
- Jedes Viertel zeigt seinen Boden (`ground`: grass, paved, forest, sand, snow, rock) mit weichem Rand zum Nachbarn; `rocks` und Wasser verbieten Bauten, eine Straße darf über Wasser innerhalb offenen Lands (Brücke); `needs_water` verlangt ein angrenzendes Wasserfeld, Grund „Wasser fehlt“.
- Zwischen zwei Weltblöcken liegt ein gezeichneter Weg.
- Hohe Gebäude verdecken nichts dauerhaft: Vor Schatten und Auswahl werden sie durchscheinend; Zoom und Schieben bleiben wie bisher.

## Checkliste

- [x] `city-scene.service.ts` auf alle Welten erweitern; Züge an die Welt des Gebäudes bzw. des Lands schicken. Vor jedem Stadtzug `settle` an alle Welten der Szene.
- [x] Katalog-Funktion in `services/city-catalog.rules.ts`: Einträge aus allen Regeln mit Kennung `worldId/buildingId`, Filter, Sortierung. Listen mit `content-visibility: auto` und `loading="lazy"`.
- [x] Felder `style`, `tall`, `needs_water`, `ground`, `rocks` in Schema, `EconomyCatalog.php`, `CityRules.php`, `city.rules.ts` (neue Gründe `rock`, `needs_water`; Wasser erlaubt Straße auf offenem Land) und `data/_authoring/JSON_SCHEMA_REFERENCE.md`.
- [x] Zeichner: Bodenarten, Übergänge, Brücken, Zwischenweg, Durchsicht.
- [x] Route `/stadt?welt=<id>` rückt diese Welt in die Mitte; die Galaxie erhält „Meine Stadt“.

## Report-Back

29.12.2026. Die gemeinsame Karte zeigt alle geladenen Basiswelten, fehlende Regeln lassen das zugehörige Land grau. Zwei synthetische Weltstände im lokalen Browser bestätigen die Buchung. Der Bau auf Westheimer Land kostet genau 1 Holz in Ostheim. Westheim behält 60 Holz. Der Katalog zeigt 120 Einträge und findet 54 über Welt und Beschreibung. Die Filter überstehen den Wechsel zur Karte. Scrollen und verzögertes Bildladen wurden bei 390×844, 844×390 und 1366×800 geprüft. Die Stadtregelproben im Frontend und in PHP sind grün. Die Geländeprobe bestätigt Straßenzüge als Brücken auf offenem Land, die Bausperre auf Felsen und die erforderliche gemeinsame Kante mit dem Wasser. Typprüfung, Lint, Build und PHP-Formatprüfung sind grün. Der Build warnt beim CSS-Budget des Baukatalogs. Am Gerät und mit echten zweiten Weltinhalten ungeprüft. Nicht ausgeliefert.
