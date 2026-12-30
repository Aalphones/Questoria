# Smartphone: Lern- und Logikmechaniken

Ergänzung zur [Spielgefühl-Überarbeitung](2026-12-30_spielgefuehl-lernwerkstatt.md).
Die Bedienung muss bei kleinen Bildschirmen ohne pixelgenaues Treffen,
versehentliche Doppelaktionen und unnötiges Scrollen funktionieren. Kein
automatisches Lösen der Aufgabe: die Alternative vereinfacht die Handbewegung,
nicht die Entscheidung. Event- und Content-Schemata sowie gespeicherte
Interaktionsschlüssel sind unverändert.

| Mechanik | Technische Korrektur im Mobilbetrieb | Einfache Alternative / Bedienung |
|---|---|---|
| Quiz | Touch-Manipulation ohne Browser-Doppeltippzoom auf Antworten; kompakter Mehrfachauswahl-Raster, kurze Reset-Aktion. | Große antippbare Antwortkarten; Mehrfachwahl und Prüfen bleiben. |
| Texteingabe | Elastische Zifferntastatur (mind. 44 px), Cursor/Selektion bei Einfügen/Löschen respektiert, Enter/Done am nativen Texteingabefeld; IME-Komposition vor Prüfung abschließen. | Native Tastatur bei Text; Zahlen über große Spieltasten oder Hardware-Tastatur. Kein Wischzwang. |
| Wort-Bild-Zuordnung | Ein Finger besitzt die aktuelle Kartenbewegung; Fingerkante scrollt die Karte mit, die tatsächlich sichtbare Bildkarte ist beim Loslassen das Ziel. Kein fremder Pointer beendet den Zug; Browserabbruch räumt den Zustand auf. | Beide Reihen antippen; explizit „Nur tippen“ macht das Scrollen über Karten möglich, ohne sie zu bewegen. |
| Memory | Mindestkartenfläche und kompakte paarbezogene Fortschrittsanzeige auch in niedrigen Querformaten; bereits vorhandener Zwei-Karten-Vergleich bleibt gesperrt bis Rückseite sichtbar. | Einzelne Karten tippen; Fokus/Navigation und reduziertes Bewegungsverhalten bleiben. |
| Lichtfolge / Klangwerkstatt | Schneller Pointer-Hit für Pads, mehrere Finger zur selben Zeit möglich. Bei authored kleinen/geometrischen Instrumentflächen alternative große Pad-Bank für Smartphones (wechselbar); keine geometrische Fehlprüfung in dieser Bank. | Große Pads, Zeichen/Labels statt reine Farbcodierung, Zeigen/Wiederholen, Tempo und Rücknahme; kein Drücken auf die winzige gemalte Stelle erforderlich. |
| Sortieren | Pro Aufgabe exklusiver Pointer-Besitz; Loslassposition neu prüfen statt letztes Move-Ereignis, Clip real hit-testen, an Kanten automatisch scrollen, Cancel/LostCapture/Destroy räumen Hover und Drag auf. | Tap-Quelle, Tap-Korb; „Nur tippen“ erlaubt Scrollen über Objekte. |
| Zahlenstrahl | Diskrete Rail-Hitprüfung statt vom Browser-Slider-Thumb abweichender Skala. Horizontale Bewegung rastet exakt auf Tickzentren, vertikale Seitengeste startet kein Spielzug, Kante scrollt weiter. Schnelles direktes Feld-Tippen bleibt. | Pfeil-Stepper zum Kandidaten und „Hier landen“ in festem Aufgaben-Fuß, native Range für Tastatur/Assistive Tech. |
| Logikpfad / Netz | Feldraster behält ≥44 px pro Spalte; bei sehr großen Brettern läuft nur das Brett horizontal, nicht die Aktionsleiste. Befehlskette bleibt einzeilig, führt nicht zu ständig versetzten Tasten. Symbol-Befehlstasten sowie Start/Pause/Schritt/Prüfen in Aufgaben-Fuß. | Befehle und Felder antippen, Schrittmodus; Netzteile antippen und prüfen. |
| Aufmerksamkeit | Bewegtes Ziel pausiert seine Bewegung unter gehaltenem Finger; Treffer erst bei kontrolliertem Loslassen, Wischen/Scrollen/Abbruch zählt nicht, keine zweite Click-Auswertung. | Ruhige Ziele, Langsam und Alles zeigen ohne Zwang zum Zeitwert; „Warten“ im festen Fuß. Optionalfunktionen als kompakte Auswahl. |
| Mengenbrett | Nur ein besessenes Drag-Stück; zielgenaues sichtbares Droppen und Kantenrollen, größere Tokens, nur besetzte Stücke beanspruchen Gesten. | +/− und zweimal tippen zum Transfer; Nur tippen aktiviert natives Rollen. Der Umtausch / Mengenwert bleibt weiterhin Aufgabe. |
| Raster | Pinsel-Geste mit exklusivem Finger, Zwischenfelder und Kantenrollen, gesamter Strich ein Undo; ausdrücklich zwischen Malen und Verschieben wechseln. | Palette wählen, einzelne 44-px-Rasterzellen tippen. Verschieben/Zoom bei großen Rastern. |
| Messinstrumente | Vergrößerte Uhr, Hub-Totzone, tatsächliche Release-Koordinate, LostCapture beendet nur eigene Geste; native Slider-Bewegung ein Undo. 44-px-Kalenderfelder, Mengenbank/Münzen/Waage mit Scroll- und Drag-Besitz. Prüfen/Undo/Reset im festen Aufgaben-Fuß. | Uhr Stunden-/Minutenwahl und ±; Gefäß/Lineal/Temperatur/Zeitachse Native Range und ±; Kalender direkter Tap; Kasse/Waage Münze/Gewicht antippen oder ziehen, „Nur tippen“. |

## Reichweite und Einschränkungen

Die Eingabegesten sind lokale Komponenten-/Direktivenzustände. Beim Verlassen
der Aufgabe werden Capture und Scroll-Loop verworfen, ohne Speicherwerte zu
löschen. Keine neue Sensornutzung, keine Pflicht zum Gyroskop. Reale
geräteabhängige Browser-/Touch-Abnahme bleibt beim Betreiber; kein manueller
Spieltest, kein Deployment durch diese Änderung. Sehr große konfigurierbare
Raster müssen sinnvoll scrollbar bleiben, statt unlesbar zu schrumpfen;
zentrale Aktionsleisten dagegen sind außerhalb ihres Scrollbereichs.

## Technischer Nachweis

Zehn fokussierte lokale Proben: Primärpointer/Owner/Slop; bereits beendete
Capture-Operation; alle 21 Tickzentren und Grenzen; Scroll-Kantenfunktion;
sichtbarer/gesperrter Hit-Test; Sortier-Pointer-Besitz inklusive fremdem
Abbruch; echte Scrollbewegung und erneuter Hover ohne Pointermove;
Keypad-Caret und Auswahllöschen; bisheriger Mengenumtausch; Rasterstrich
und Uhr-Rollover. Angular-Templateprüfung, Lint und Produktionsbuild ohne
Fehler; Budget-Warnungen bestehender Komponenten bleiben möglich.
