# Phase 8 — Endlose Galaxiekarte (Planetenkarte)

**Status:** umgesetzt

**Rating:** heikel — neues Bauteil mit eigener Zeichenschleife (Canvas), eigener Eingabe-Logik und eigener Barrierefreiheit; löst die Kachelkarte der Planetenkarte ab.

**Setzt voraus:** Phase 5 (Panel `qst-map-panel`) und Phase 4 (Legenden-Dialog als Vorlage). Unabhängig von Phase 7.

## Warum

Sascha will auf der Planetenkarte den Eindruck einer **unendlichen Galaxie mit unendlich vielen Welten**: in jede Richtung ziehbar, hinter jeder Welt liegt die nächste. Das geht mit einer endlichen Kachelkarte nicht. Entschieden am 13.11.2026 nach Klickdummy: `entwuerfe/galaxie-karte-klickdummy.html` (in diesem Plan-Ordner) — „so gefällt mir das". **Der Klickdummy ist das verbindliche Aussehen und Gefühl**; was dort anders aussieht als im Text unten, gilt wie im Dummy.

**Folge für Phase 6:** `data/hub/map_planetenkarte.webp` (und der Himmel-Prompt-Ablauf dafür) ist damit überholt — die Planetenkarte zeigt kein Bild mehr, sondern wird zur Laufzeit gezeichnet. Die Datei wird nicht gelöscht (E7), nur nicht mehr geladen. Die Bildarbeit aus Phase 6 für diese Karte war damit vergebens; die Ortskarten- und Etappenkarten-Bilder bleiben.

## Kontext — was gelesen werden muss

| Datei | Warum |
|---|---|
| `entwuerfe/galaxie-karte-klickdummy.html` | **das ganze Skript.** Weltgenerator (`h`, `chunk`), Ebenen (`starLayer`), Zeichnung, Eingabe (Ziehen mit Schwung, Pinch, Rad), Heimat-Knopf |
| `frontend/src/app/features/main-hub/main-hub.ts` + `.html` + `.scss` | heutige Planetenkarte: `continueThemeId`, `statusLabel`, `chooseTheme`, Panels |
| `frontend/src/app/features/main-hub/theme-card/` | wie das Weltbild (`cover`) heute bezogen wird (`themeAssetUrl`) |
| `frontend/src/app/ui/map-canvas/map-canvas.ts` | Zeigerlogik als Vorbild (Tipp/Ziehen, Zwei-Finger), Zoom-Knöpfe, Legenden-Dialog |
| `frontend/src/app/ui/map-panel/` | das Panel bleibt, wird weiter projiziert |
| `frontend/src/styles/_tokens.scss` | Farben für die Zeichnung werden aus Zweck-Tokens gelesen |
| `docs/decisions/019-panzoom-ohne-bibliothek.md` | keine Fremdbibliothek, gilt weiter |
| `docs/conventions/angular.md` · `css.md` | Signals, `OnPush`, Zweck-Tokens |

## Entscheidungen

**E1 — Neues Bauteil `ui/galaxy-canvas/` (`qst-galaxy-canvas`), `map-canvas` bleibt unberührt.** Die Kachelkarte bleibt für Etappen- und Ortskarte. Die Galaxie hat keinen Weltrand, keine Kacheln, keinen Nebel — ein Bauteil, das beides kann, wäre ein Bauteil mit zwei Hälften. Das neue Bauteil projiziert wie `map-canvas` Inhalt (`<ng-content>`), damit Panel und Erfolge-Leiste in `main-hub` bleiben.

**E2 — Gezeichnet wird auf `<canvas>`, nicht mit DOM.** Tausende Sterne und Welten als Elemente wären zu schwer. Eine Zeichenschleife (`requestAnimationFrame`), Gerätepixel-Skalierung bis 2×, Aufräumen über `DestroyRef` (Schleife stoppen, `ResizeObserver` trennen).

**E3 — Die Welt entsteht aus Zufallszahlen, nicht aus Daten.** Eine reine Funktion `hash(a, b, k) → [0,1)` (Code aus dem Dummy) erzeugt für jede Gitterzelle immer dasselbe: Sterne, Nebelflecken, Welten. Gitter: **Bereiche von 900 Weltpixeln** (`CHUNK`). Zwischenspeicher je Bereich, bei über 1500 Einträgen leeren. Damit gibt es keinen Rand und keine Datenmenge. Die Hashfunktion und die Verteilungswerte kommen **unverändert aus dem Dummy** — sie sind dort am Bildschirm abgenommen.

**E4 — Drei Arten von Welten, wie im Dummy.**

| Art | Wo | Darstellung | Bedienbar |
|---|---|---|---|
| installiert | Position nach E5 | leuchtend, Weltbild (`cover`) als Kugel, pulsierender Ring, Namens-Schild mit Status | ja → `chooseTheme` |
| entdeckt | erzeugte Welten bis `HINT_DIST = 2300` Weltpixel Abstand zur nächsten installierten | blass, gestrichelter Ring, Name mit „· verschlossen" ab Zoom 0,45 | nein, Meldung „Name: noch verschlossen." |
| unbekannt | weiter draußen | graue Scheibe mit „?", wird mit Entfernung blasser (nie unter 30 %) | **nein** |

Erzeugte Welten dürfen nie näher als 650 Weltpixel an einer installierten liegen. Die Fragezeichen-Welten sind leer — sie sind keine Zusage, dass dort eine Welt kommt; deshalb nicht antippbar.

**E5 — Installierte Welten bekommen ihre Position automatisch.** Welt `i` der Liste `installed_themes` (Reihenfolge der Datei) sitzt auf einer Goldwinkel-Spirale: `winkel = i * 2,39996`, `radius = 900 * sqrt(i)`, Welt 0 im Ursprung. Gleich dazu: eine neu installierte Welt erscheint ohne Content-Änderung an einer vorhersehbaren Stelle. Die Felder `tile_id`, `x`, `y`, `size` in `main_hub.json → installed_themes` werden von der Planetenkarte **nicht mehr gelesen** (bleiben im Schema stehen, Aufräumen = Follow-up). Weltradius fest 92 (Zoom 1), nicht aus `size`.

**E6 — Zoom und Eingabe wie im Dummy.** Zoom 0,3 … 2,2, multiplikativer Schritt 1,15 (Rad, Knöpfe 1,15²); Zoom um den Cursor/die Fingermitte. Ziehen mit **Schwung** (Auslaufen mit 0,94 pro Bild, nur wenn die Bewegung beim Loslassen noch lief), Zwei-Finger-Zoom und -Schieben, Tipp-Schwelle 6 px (wie `map-canvas`). Kein Klemmen, keine Grenzen. Treffer-Test auf Bildschirmradius mindestens 24 px.

**E7 — Der Heimat-Knopf ersetzt die Minikarte.** Eine Minikarte einer endlosen Karte gibt es nicht. Stattdessen: ist die Heimatwelt (Welt 0) außerhalb des Bildes, erscheint am Bildrand ein orangener Knopf „Heimat · x,x Lj" mit Pfeil in ihre Richtung; Antippen fliegt hin (900 ms, abbremsend; bei „Bewegung reduzieren" sofort). Zusätzlich Zoom-Knopf „⟲" = Flug zur Heimat auf Zoom 0,75. Im Panel steht die Entfernung zur Heimat („Lj" = Lichtjahre, 100 Weltpixel), erst ab 300 Pixeln.

**E8 — Farben aus Zweck-Tokens, nicht roh.** Beim Start liest das Bauteil die nötigen Farben einmal per `getComputedStyle` vom Host: Void, Pergament, Tinte, Akzent, Fog-deep, Label-Hintergrund. Die Farbtöne der erzeugten Welten und Nebel sind **Rechenwerte** (HSL aus dem Hash), keine Design-Farben, mit einem Satz Kommentar. Fehlen Tokens, die der Dummy als rohe Werte nutzt (z. B. blasser Planet `#c9bfae`), werden dafür Zweck-Tokens ergänzt (`--color-galaxy-*`) statt rohe Werte zu übernehmen.

**E9 — Barrierefreiheit: das Canvas ist für Hilfstechnik unsichtbar, die Welten nicht.** `<canvas aria-hidden="true">`. Daneben eine `visually-hidden`-Liste mit je einem `<button>` pro **installierter** Welt (Name, Status), Tab-erreichbar, löst `chooseTheme` aus. Fokus-Rahmen: deutlich sichtbar durch Springen der Kamera auf die Welt (`flyTo`) beim Fokussieren. Der Heimat-Knopf und die Zoom-Knöpfe sind echte `<button>`s mit `aria-label`, mindestens 44 × 44 px.

**E10 — Bewegung reduzieren.** Kein Pulsieren, kein Schwung (`vx = vy = 0`), Flüge springen. Prüfen per `matchMedia('(prefers-reduced-motion: reduce)')`.

**E11 — Weicher Bildrand statt Kante.** Die Bühne bekommt innen einen Schlagschatten-Verlauf in Void-Farbe (`inset box-shadow`, wie im Dummy `.vignette`), damit die Galaxie im Rahmen ausläuft statt hart abzuschneiden.

**E12 — Legende, Zoom-Knöpfe, Panel wie bisher.** Der Legenden-Dialog (Knopf „?") zeigt drei Zustände (installiert, entdeckt, unbekannt) — Aufbau wie in Phase 4, Inhalt wie im Dummy. Das Panel (Phase 5) bleibt unverändert: `tag="Planetenkarte"`, `title="Deine Themenwelten"`, Hinweis neu: „Zieh in eine Richtung – hinter jeder Welt liegt die nächste." Das Erfolge-Panel in `main-hub` bleibt unverändert.

**E13 — Einstieg: Kamera auf der zuletzt gespielten Welt.** `focusThemeId` (= `continueThemeId()`) zentriert beim Öffnen einmalig auf diese Welt, sonst auf Welt 0; Startzoom 0,75.

**Verworfen:** die Kachelkarte endlos machen, indem Kacheln nachgeladen werden — braucht unendlich viele erzeugte Bilder, und das Kachelsystem sieht Nebel/Freischaltung vor, die es in der Galaxie nicht gibt. Verworfen: Welten als DOM-Elemente über dem Canvas — Position pro Bild neu zu rechnen kostet auf dem Tablet.

**🟡 Risiken:**
- Rechenaufwand auf dem Tablet: ein Neuzeichnen mit Verläufen pro Bild. Gegenprobe am Gerät (Smoke). Ausweg, falls es ruckelt: Nebelflecken nur bei Stillstand zeichnen, Vordergrundstaub streichen, Gerätepixel auf 1,5 begrenzen.
- Fragezeichen-Welten wirken wie ein Versprechen. Sie sind es nicht; die Legende sagt „Dahinter geht es immer weiter", nicht „Hier kommt eine Welt".

## Abnahmekriterien

1. Die Planetenkarte lässt sich in jede Richtung beliebig weit ziehen; es gibt keinen Rand, keine Wand, kein Zurückfedern.
2. Hinter jeder Richtung tauchen immer neue Welten auf; kehrt man an eine Stelle zurück, sieht sie genauso aus wie vorher.
3. Die installierte Pokémon-Welt zeigt ihr Weltbild als Kugel mit pulsierendem Ring und Namens-Schild mit Status („Offen · Etappe 2" usw.); Antippen führt zur Lernstufen-Auswahl.
4. Entdeckte Welten sind blass mit gestricheltem Ring und nicht antippbar (Meldung); unbekannte Welten sind Fragezeichen und reagieren auf nichts.
5. Ziehen läuft mit Schwung aus; Mausrad und Zwei-Finger-Zoom halten den Punkt unter Cursor/Fingermitte fest.
6. Ist die Heimatwelt außerhalb des Bildes, erscheint der „Heimat"-Knopf mit Pfeil in die richtige Richtung und Entfernung; Antippen fliegt hin.
7. Auf Handybreite (< 42rem) ist das Panel eine Leiste unten, Zoom-Knöpfe bleiben erreichbar und überlappen die Leiste nicht.
8. Alle installierten Welten sind per Tastatur erreichbar und auslösbar; das Canvas wird nicht vorgelesen.
9. „Bewegung reduzieren": kein Pulsieren, kein Auslaufen, trotzdem alles bedienbar.
10. Weiterspielen- und Erfolge-Bereich auf der Seite funktionieren wie vorher.
11. Ziehen und Zoomen auf dem Tablet bleibt flüssig.
12. `npm run lint` und `npm run build` laufen sauber durch.

## Checkliste

- [x] `ui/galaxy-canvas/` anlegen: `galaxy-canvas.ts`, `.html`, `.scss`, ggf. `galaxy-world.ts` für die reinen Funktionen (`hash`, `chunk`, Namensgenerator, Positionen nach E5) — getrennt von der Zeichenschleife, damit sie lesbar bleiben. Vorlage für Struktur und Namen: `ui/map-canvas/`.
- [x] Eingänge: `worlds` (`readonly GalaxyWorld[]` mit `id`, `name`, `coverUrl`, `statusLabel`, `active`), `focusWorldId` (`string | null`), `startZoom` (Vorgabe `0.75`). Ausgang: `worldChosen` (`output<string>()`). Keine Content-Typen im Bauteil, nur diese Anzeigeform.
- [x] Weltgenerator (E3, E4, E5) aus dem Dummy in TypeScript übernehmen — typisiert, ohne `any`, mit Doc-Kommentaren in der Tonlage der Nachbardateien.
- [x] Zeichenschleife (E2): Hintergrund, Sternebenen (Faktoren 0,3 / 0,6 / 1 / 1,5), Nebelflecken, Sternenstraßen zwischen Nachbarwelten, Routen zwischen installierten Welten, Welten nach Art, Beschriftungen.
- [x] Weltbild (`cover`) laden: `Image`-Objekt je installierter Welt, bis es geladen ist Platzhalterkugel; als Kreis geclippt gezeichnet.
- [x] Eingabe (E6): Zeigerereignisse mit Zwei-Finger, Schwung, Tipp-Schwelle, Rad.
- [x] Heimat-Knopf, Zoom-Knöpfe, Legenden-Dialog, Panel-Projektion (E7, E12).
- [x] Zugängliche Liste (E9) und Bewegung-reduzieren (E10).
- [x] Zweck-Tokens `--color-galaxy-*` ergänzen, soweit der Dummy rohe Werte nutzt (E8).
- [x] `main-hub.html` / `.ts` / `.scss`: `qst-map-canvas` durch `qst-galaxy-canvas` ersetzen; `tiles`, `unlockedTileIds`, `points`, `pointX/Y`, `resolveTileOrigin`-Import und `qst-theme-card`-Knoten entfernen (`qst-theme-card` fällt für die Planetenkarte weg; prüfen, ob `ThemeCard` anderswo benutzt wird, sonst Komponente stehen lassen und als Follow-up notieren). `chooseTheme` und `statusLabel` bleiben.
- [x] `docs/decisions/025-endlose-galaxiekarte.md` schreiben — insbesondere „zur Laufzeit erzeugt statt Kacheln" und die Fragezeichen-Welten.
- [x] `docs/code-map.md`: Zeile „Main-Hub" auf das neue Bauteil ziehen, `ui/galaxy-canvas/` als eigene Zeile „Galaxiekarte" aufnehmen (statt unter „Gemeinsame UI").
- [x] `docs/design/README.md` → „Bewusste Abweichungen vom Prototyp": Punkt zur Galaxiekarte ergänzen. `docs/glossary.md`: „Lj" (Lichtjahr = 100 Weltpixel) aufnehmen.
- [x] `data/_authoring/image-prompts/MAPS.md`: Hinweis, dass die Himmel-Leinwand nicht mehr verwendet wird (Abschnitt bleibt als Historie).
- [x] Aufräumen (nicht Teil dieser Phase, als Follow-up in der README vermerkt): `hub_map` und `installed_themes[].tile_id/x/y/size` aus Schema, JSON, `content.types.ts`, `content.service.ts`, `JSON_SCHEMA_REFERENCE.md`, `glossary.md`, `HANDOFF.md` — **Vermerk steht in der README unter „Follow-ups"; die Arbeit selbst bleibt offen.**
- [x] `npm run lint`, `npm run build` im Frontend.

## Report-Back

**Status:** umgesetzt am 13.11.2026. `npm run lint` sauber, `npm run build` erfolgreich. Keine Tests (Projektentscheidung), kein Live-Lauf — der Sichtabgleich gegen den Klickdummy steht im Plan-Ende-Smoke aus.

**Gebaut:** `ui/galaxy-canvas/` in sieben Dateien statt einer — `galaxy-world.ts` (Hash, Weltgenerator, Spiralpositionen, Zwischenspeicher), `galaxy-renderer.ts` (Zeichnung), `galaxy-camera.ts` (Kamera, Flug, Schwung), `galaxy-gestures.ts` (Zeiger, Pinch, Rad), `galaxy-home.ts` (Heimat-Knopf-Geometrie), `galaxy-palette.ts` (Farben aus Zweck-Tokens), `galaxy-covers.ts` (Weltbilder laden) plus Komponente, Typen. `main-hub` bindet das Bauteil; `map-canvas` ist nicht angefasst. Fünf neue Zweck-Tokens `--color-galaxy-*` in `_tokens.scss`. ADR-025, Code-Map, Design-README, Glossar („Lj"), MAPS.md nachgezogen.

**Abweichungen vom Plan und Dummy:**
- Neuer Ausgang `homeDistanceChange` (Weltpixel, `null` unter 300) — der Plan verlangt die Entfernung „im Panel", das Panel gehört aber `main-hub`; dort setzt es den Hinweistext zusammen.
- Das Namens-Schild installierter Welten ist zweizeilig (Name, darunter der Status), weil der Plan den Status im Schild verlangt, der Dummy nur den Namen zeigte.
- Der Dummy-Emoji-Marker auf installierten Welten entfällt; stattdessen das Weltbild. Ohne geladenes Bild eine Platzhalterkugel.
- Die zuletzt gespielte Welt (`active`) hat einen kräftigeren Schein (0,55 statt 0,35) — der Plan nannte das Feld, ließ aber offen, wofür.
- Beim Tastaturfokus auf der unsichtbaren Liste zeichnet die Karte zusätzlich einen Fokusring um die Welt, nicht nur der Kamerasprung.
- Bei reduzierter Bewegung wird nur bei Änderung neu gezeichnet (Plan sagt dazu nichts; spart Strom).
- Farben laufen über `globalAlpha` statt über `rgba(...)`-Strings, weil Zweck-Tokens `color-mix()` enthalten können, das sich nicht zerlegen lässt. Blasse Planeten nutzen `--color-map-fog-deep` (Dummy: `#c9bfae`, rechnerisch fast gleich).

**🟡 Unsicherste Stelle:** `galaxy-palette.ts` setzt voraus, dass das Canvas `color-mix(...)`-Strings als `fillStyle` versteht (betroffen ist nur `--color-map-fog-deep` für die Fragezeichen-Scheiben; versteht ein Browser es nicht, behalten sie die vorherige Füllfarbe). Prüfstein: unbekannte Welten sind beim Sichtabgleich blassbeige Scheiben mit „?".

**🟡 Weitere Randbefunde:** Das SCSS des Bauteils überschreitet das 4-kB-Budget um 413 Byte (Warnung, kein Fehler) — wie bei `map-canvas` und sechs weiteren Dateien. Der Rechenaufwand auf dem Tablet ist nicht gemessen (Risiko im Plan, Smoke Punkt 11).

**Follow-ups:** Aufräumen von `hub_map` und `installed_themes[].tile_id/x/y/size`, der nicht mehr benutzten `features/main-hub/theme-card/` und `ContentService.hubAssetUrl` — in der README unter „Follow-ups" vermerkt.
