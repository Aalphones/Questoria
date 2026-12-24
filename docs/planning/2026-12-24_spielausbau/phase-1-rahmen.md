# Phase 1 · Rahmen und Weltkleid

## Kontext

[Kontrakt](README.md#rahmen), Abschnitt „Weltkleid“ · [Entwurf](artifacts/README.md): Bildschirm „Menü“, in `oberflaeche.css` Rahmen, Knöpfe, Vorrat · `frontend/src/styles/_tokens.scss`, A/app.{html,scss,ts}, A/ui/{hud,read-aloud-button,info-hint}/, A/services/{narration,auth}.service.ts, A/models/content.types.ts (`WorldConfig`), B/Authoring/DraftValidator.php, T/schemas/v2/content.schema.json (`world`), [ADR-017](../../decisions/017-vollbild-doktrin.md), `docs/conventions/{angular,css,typescript,php}.md`, `docs/design/README.md`. Vault-Fehlerklassen: `knowledge/frameworks/angular.md` (Animationen sind je Komponente gekapselt, `@keyframes` und Verweis gehören ins selbe Stylesheet).

## Umsetzung

- [ ] ADR-049 anlegen. `docs/design/README.md` oben als abgelöst kennzeichnen, Verweis auf den Entwurf. Druckbogen-Maße bleiben gültig.
- [ ] `_tokens.scss`: Block `--look-*` (`ground`, `surface`, `line`, `text`, `muted`, `primary`, `on-primary`, `paper`, `on-paper`, `title-font`, `radius`, `seam`) mit den neutralen Werten des Entwurfs. Vorhandene Zweck-Tokens bleiben, bis ihr letzter Nutzer umgezogen ist.
- [ ] `A/services/world-look.rules.ts`: reine Funktion `lookVariables(look | null)`. Schrift je Fläche nach höherem Kontrast aus `#14202c` und `#fbf4e6`, Linie als Mischung aus Fläche und Schrift. `A/services/world-look.service.ts` setzt die Variablen auf der App-Hülle, sobald sich die Welt der Route ändert, und nimmt sie auf Seiten ohne Welt zurück.
- [ ] `world.look` in Schema, `content.types.ts` und `JSON_SCHEMA_REFERENCE.md`. `B/Authoring/LookRules.php`, aufgerufen aus `DraftValidator`, prüft den Kontrast jeder Fläche (`low_contrast` mit Pfad und erreichtem Wert).
- [ ] Bausteine unter `A/ui/`: `icon/` (Pfade aus `P` in `oberflaeche.js`), `round-button/`, `main-button/` (Text, kleine Zeile, Symbol, wahlweise `routerLink`), `stock-bar/` (Bild, Zahl, zugänglicher Name), `note/` (Zettel auf Papierfläche mit Titel, Text, Aufnahme, Inhalt), `toast/` (Hinweis, 2,6 Sekunden, `role="status"`).
- [ ] `read-aloud-button`: 44 Pixel, zeigt über ein Signal aus `NarrationService`, dass gerade diese Zeile gesprochen wird; ein zweiter Tipp stoppt. Auch bei ausgeschaltetem Vorlesemodus bedienbar, nur „Ton aus“ sperrt ihn mit dem Hinweis „Ton ist aus“.
- [ ] `A/ui/game-menu/`: Menü des Entwurfs als Überlagerung mit gefangenem Fokus, Escape und Rückgabe des Fokus. Karte, Stadt und Sammlung nur, wenn die Welt sie hat. Schalter Ton und Vorlesen; Musik kommt in Phase 15 dazu. Speicherstand als eine Zeile, nur wenn etwas nicht gesichert ist, mit den Texten aus `save-status.texts.ts`.
- [ ] Der alte `hud` bleibt an allen Bildschirmen, die noch nicht umgezogen sind.

## Abnahmekriterien

- [ ] Alle Bausteine stimmen im Telefon quer mit dem Entwurf überein (Maße, Rundung, Naht), geprüft an Bildschirmfotos über `tools/browser`.
- [ ] Eine Welt mit `look` färbt Rahmen und Menü, das Verlassen stellt den neutralen Rahmen her.
- [ ] Ein `look` ohne ausreichenden Kontrast wird mit Stelle und Wert abgelehnt.
- [ ] Menü mit Tastatur und Finger bedienbar, bei 360 Pixel Breite ohne abgeschnittenen Eintrag.
- [ ] `npm run lint`, `npm run build` und `composer lint` sind grün, `tools/m3/run.sh` besteht.

## Report-Back
