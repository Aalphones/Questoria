# Phase 2: Neue Stadtoberfläche

## Kontext

Lesen: README dieses Plans, [`artifacts/README.md`](artifacts/README.md) und `artifacts/stadt.html` (Funktionen `head`, `bottom`, `buildMenu`, `cards`, `info`, `float`, `anchor`, `note`, `lager`, das CSS dazu), `docs/decisions/049`, `053`, `docs/conventions/angular.md`, `css.md`, `docs/design/`. Code: `features/base/` vollständig, `services/{base-view,city-view}.rules.ts`, `app.routes.ts`, `features/main-hub/`, `features/chapters/chapters.ts`, `features/atelier/atelier.ts`.

Fehlerklassen: Angular „Animation startet nicht, Keyframe-Name läuft ins Leere“.

Der Entwurf zeigt Aufbau und Abläufe. Zeichenketten als HTML, globale Zustände und der vereinfachte Zeichner werden nicht nachgebaut.

## Abnahmekriterien

- Route `/stadt` zeigt die Stadt; `theme/:themeId/base` leitet dorthin und rückt das Land dieser Welt in die Mitte. Galaxie, Kapitelauswahl und Atelier führen dorthin.
- Kopfleiste: links Galaxie (Symbol und Wort) und die Leiste „n frei“ mit Stimmungsgesicht und Prozentwert, daneben die Rohstoffe der Welt in der Bildmitte; rechts Umbauen und Abreißen (ab Phase 3 sichtbar). Antippen der Werte öffnet „Lager und Freude“.
- Unten links „Ansicht“, unten rechts „Bauen“ als großer runder Knopf; „Noch eins“ nach einem Bau, wenn dasselbe Gebäude erneut baubar ist.
- Baumenü: im Hochformat eine Leiste unten (214 px), im Querformat eine Spalte links (höchstens 300 px); die Stadt bleibt sichtbar und bedienbar. Reiter mit Symbol und Wort, Suchen-Knopf mit Feld für Name, Welt und „Baubar“. Karten: Name, Bild, Kosten mit Symbolen (fehlende rot), Zustandszeichen, „?“.
- Tippen auf eine baubare Karte beginnt das Platzieren; „?“ und nicht baubare Karten öffnen das Info-Fenster mit Wirkung, Kosten, Größe und Errichten bzw. dem Grund.
- Platzieren: Schatten auf dem nächsten freien Platz, Raster, grüner oder roter Rahmen mit vier Pfeilen, Grund in höchstens zwei Wörtern, Ziehen mit dem Finger, Leiste „Bauen/Abbrechen“ am Gebäude. Vor der Bestätigung wird nichts abgebucht. Gebäude vor dem Schatten werden durchscheinend.
- Jeder Knopf außer Schließen und Vorlesen trägt Symbol und Wort.
- Das Info-Fenster nennt zusätzlich Stufen, Anzahl vorhanden und bei fehlendem Material oder Bauplan den Fundort; der Grund ist vorlesbar.
- Am Rechner: Pfeiltasten verschieben den Schatten, Enter baut, Escape bricht ab. Schieben und Zoomen baut nie.
- Gebäude ohne nötigen Anschluss tragen auf der Karte eine rote Grundfläche, rote Kontur und ein Zeichen „Weg fehlt“, auch während des Straßenlegens und -entfernens; die Markierung verschwindet, sobald eine Straße daneben liegt.
- Fehlt einem Gebäude der nötige Weg, bietet sein Fenster „Weg legen“ an und markiert passende Felder; gebaut wird erst nach Bestätigung.
- Alle bisherigen Funktionen der Stadt bleiben erreichbar: Ernten, Ausbauen, Versetzen, Abreißen, Ruine aufbauen, Viertel und Randstück kaufen, Straßen legen und entfernen, Rezept wählen, Ideenbrett, Atelier.

## Checkliste

- [x] Neue Komponente `features/city/` neben `features/base/` anlegen; die Zeichenmodule aus `features/base/city/` weiterverwenden.
- [x] Ein Dienst `services/city-scene.service.ts` setzt die Szene zusammen: aktive Welt(en), Regeln je Welt (`content.openWorld`/`loadRules`), Stände, `neighbourhoodFor`. In dieser Phase reicht eine Welt.
- [x] Beim Öffnen je Welt mit `base`: `join_city`, `settle`, `tidy_city`.
- [x] HUD, Baumenü, Info, Platzieren, Werkzeugleiste, Gebäude-, Viertel- und Lagerfenster als eigene Komponenten nach den Funktionen des Entwurfs.
- [x] Routen und Verweise umstellen; `features/base/` bleibt bis Phase 3 liegen.
- [x] `docs/design/` um den Bildschirm „Stadt“ ergänzen, `docs/code-map.md` nachziehen.
- [x] Sichtprobe mit `tools/browser/shot.cjs` bei 390×844, 844×390 und 1366×800.
- [x] Ausliefern ist Saschas Schritt; danach sein Blick auf Telefon und Desktop, bevor Phase 3 beginnt.

## Report-Back

Umgesetzt am 29.12.2026; Sascha hat am selben Tag „passt, Phase 3 kann los“ gemeldet. Build und Lint grün; Sichtprobe in drei Größen mit nachgebildeter API, Probestadt und Platzhalterbildern, ohne Konsolenfehler.

Abweichungen vom Plan:

- Die Stadt einer Welt liegt unter `/stadt/<id>`; `/stadt` allein führt in die zuletzt gespielte Welt mit Stadt.
- „Ansicht“ klappt Gebäude, Karte, Atelier und Menü auf.
- Umbauen, Abreißen-Werkzeug und Inventar fehlen bis Phase 3. Eingelagerte Gebäude meldet ein Hinweis.
- Das Gebäudefenster ist der bisherige Zettel (`city-note/`), kein neues Fenster.
- Beim Platzieren schließt das Baumenü.
- Mit geändert, auch für die alten Bausteine: fehlende Kosten rot, Zeichen an den Knöpfen.

Ungeprüft: echte Gebäudebilder auf der neuen Oberfläche, Einstieg über `/stadt` und die Weiterleitung von der alten Adresse.
