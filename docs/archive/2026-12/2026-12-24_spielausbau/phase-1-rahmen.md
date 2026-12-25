# Phase 1 · Rahmen und Weltkleid

## Kontext

[Kontrakt](README.md#rahmen), Abschnitt „Weltkleid“ · [Entwurf](artifacts/README.md): Bildschirm „Menü“, in `oberflaeche.css` Rahmen, Knöpfe, Vorrat · `frontend/src/styles/_tokens.scss`, A/app.{html,scss,ts}, A/ui/{hud,read-aloud-button,info-hint}/, A/services/{narration,auth}.service.ts, A/models/content.types.ts (`WorldConfig`), B/Authoring/DraftValidator.php, T/schemas/v2/content.schema.json (`world`), [ADR-017](../../../decisions/017-vollbild-doktrin.md), `docs/conventions/{angular,css,typescript,php}.md`, `docs/design/README.md`. Vault-Fehlerklassen: `knowledge/frameworks/angular.md` (Animationen sind je Komponente gekapselt, `@keyframes` und Verweis gehören ins selbe Stylesheet).

## Umsetzung

- [x] ADR-049 anlegen. `docs/design/README.md` oben als abgelöst kennzeichnen, Verweis auf den Entwurf. Druckbogen-Maße bleiben gültig.
- [x] `_tokens.scss`: Block `--look-*` (`ground`, `surface`, `line`, `text`, `muted`, `primary`, `on-primary`, `paper`, `on-paper`, `title-font`, `radius`, `seam`) mit den neutralen Werten des Entwurfs. Vorhandene Zweck-Tokens bleiben, bis ihr letzter Nutzer umgezogen ist.
- [x] `A/services/world-look.rules.ts`: reine Funktion `lookVariables(look | null)`. Schrift je Fläche nach höherem Kontrast aus `#14202c` und `#fbf4e6`, Linie als Mischung aus Fläche und Schrift. `A/services/world-look.service.ts` setzt die Variablen auf der App-Hülle, sobald sich die Welt der Route ändert, und nimmt sie auf Seiten ohne Welt zurück.
- [x] `world.look` in Schema, `content.types.ts` und `JSON_SCHEMA_REFERENCE.md`. `B/Authoring/LookRules.php`, aufgerufen aus `DraftValidator`, prüft den Kontrast jeder Fläche (`low_contrast` mit Pfad und erreichtem Wert).
- [x] Bausteine unter `A/ui/`: `icon/` (Pfade aus `P` in `oberflaeche.js`), `round-button/`, `main-button/` (Text, kleine Zeile, Symbol, wahlweise `routerLink`), `stock-bar/` (Bild, Zahl, zugänglicher Name), `note/` (Zettel auf Papierfläche mit Titel, Text, Aufnahme, Inhalt), `toast/` (Hinweis, 2,6 Sekunden, `role="status"`).
- [x] `read-aloud-button`: 44 Pixel, zeigt über ein Signal aus `NarrationService`, dass gerade diese Zeile gesprochen wird; ein zweiter Tipp stoppt. Auch bei ausgeschaltetem Vorlesemodus bedienbar, nur „Ton aus“ sperrt ihn mit dem Hinweis „Ton ist aus“.
- [x] `A/ui/game-menu/`: Menü des Entwurfs als Überlagerung mit gefangenem Fokus, Escape und Rückgabe des Fokus. Karte, Stadt und Sammlung nur, wenn die Welt sie hat. Schalter Ton und Vorlesen; Musik kommt in Phase 15 dazu. Speicherstand als eine Zeile, nur wenn etwas nicht gesichert ist, mit den Texten aus `save-status.texts.ts`.
- [x] Der alte `hud` bleibt an allen Bildschirmen, die noch nicht umgezogen sind.

## Abnahmekriterien

- [x] Alle Bausteine stimmen im Telefon quer mit dem Entwurf überein (Maße, Rundung, Naht), geprüft an Bildschirmfotos über `tools/browser`.
- [x] Eine Welt mit `look` färbt Rahmen und Menü, das Verlassen stellt den neutralen Rahmen her.
- [x] Ein `look` ohne ausreichenden Kontrast wird mit Stelle und Wert abgelehnt.
- [x] Menü mit Tastatur und Finger bedienbar, bei 360 Pixel Breite ohne abgeschnittenen Eintrag.
- [x] `npm run lint`, `npm run build` und `composer lint` sind grün, `tools/m3/run.sh` besteht.

## Report-Back

Erledigt am 24.12.2026. Kein Deploy.

- **Bausteine** liegen wie geplant unter `A/ui/`, sind aber noch auf keinem Bildschirm eingebaut. Geprüft wurden sie über eine vorübergehende Probeseite, die nicht im Repository liegt: 844×390, 390×844, 360×740 und 1280×800, neutral und mit beiden Weltkleidern des Entwurfs. Maße, Rundung und Naht stimmen, bei 360 Pixeln ist kein Menüeintrag abgeschnitten, Tab bleibt im Menü, Escape schließt und gibt den Fokus zurück.
- **Schon sichtbar auf den alten Bildschirmen** ist nur der neue Vorleseknopf: 44 Pixel, leuchtet beim Sprechen, zweiter Tipp stoppt, bei „Ton aus“ erscheint der Hinweis.
- **`look`** verlangt alle sieben Felder. `LookRules` meldet jede zu schwache Fläche einzeln, zum Beispiel `/look/ground` mit 4,17 für `#808080`.
- **Zusätzlich zum Plan:** `upgrade_world` setzt `look` auch an bestehenden Welten, sonst hätten nur neue Welten ein Weltkleid bekommen können. Der Signalhafen unter `examples/m3/` trägt eines, `tools/m3/run.sh` prüft damit den Weg bis zur Spieler-API.
- **Prüfungen:** `tools/check.ps1` und `tools/m3/run.sh` bestanden. Nicht geprüft: ein echtes Telefon und Vorlesen mit Bildschirmleser.
