# Abenteuer-Spieloberflächen: Spielfläche statt Texttafeln

Audit und Korrektur der fünf Komponentenfamilien auf Basis des integrierten
Stands a1a7401:

| Mechanik | Vorher | Änderung |
|---|---|---|
| Jump & Run | Vorrat, zwei Umschalter und Stadthilfe untereinander; Zauberleiste mitten im Spiel | Kompakter HUD mit echten Vorräten und Werkzeugen, aufklappbare Hilfe/Zauberwahl statt belegter Laufbahn; nie Lob und Dialog gleichzeitig. Touch-Pads bzw. physische Steuerung bleiben erhalten. |
| Boden-/Flug-/Trupp-Runner | Wiederholte Bedienhinweise im Startfenster, Punktestand neben Kernzielen, hoher HUD | Kurze Zielangabe, optionaler Steuerungshinweis passend zu realer Eingabeart, kompakte Lebens-/Fund-/Trupp-/Streckendaten; Punkte weiterhin im Ergebnis, volle bewegte Strecke und Flug-/Boost-Anzeige bleiben. |
| Fangspiel | Umbruch der unteren Text-/Aktionszeile; wiederholte Wurfanweisung, auf schmalen Geräten wenig Wurffläche | Größere Zielzone, kompakte einzeilige Abschluss-/Alternativaktion; nur erste Wurfhilfe oder tatsächliches Trefferfeedback. Ausgeblendete Ansage ist auch aus dem Fokusweg entfernt. |
| Zauber-Nachzeichnen | Zeichenfläche auf 56% Viewporthöhe begrenzt, im Querformat zusätzlich kleines Modal; aufgezeichnete Zauberbahn an angenommenen statt gemessenen Bildkoordinaten | Zeichenfläche nutzt die echte freie Bühne bis zur Unterkante, im Querformat daneben kompakte Werkzeuge; gemessene SVG-ViewBox wird exakt in die Bühnenposition des fliegenden Zaubers übersetzt. |
| Wimmelbild | Allgemeine TaskCard mit separatem Steuerbereich und reserviertem Footer; breites Motiv als kleine Karte hochkant | Eigene kompakte Frage-/Fortschrittszeile, große bildschirmfüllende interaktive Bühne; im Querformat Werkzeuge neben statt unter dem Motiv. Hochkant bei zoomfähigen Motiven vergrößerter Bildausschnitt mit freiem Pan/Zoom, ganzes Bild per Übersichtstaste. Fortschritt und echter Fundtext bleiben, keine langen Labels auf bereits gefundenen Zielen. |

## Verhalten und technische Grenzen
- Bildsuche verzerrt, beschneidet oder verschiebt keine authored Zielkoordinaten:
  Die Bildwelt hat ihr exaktes Seitenverhältnis. Der vergrößerte Ausschnitt lässt
  sich bis an sämtliche Bildkanten verschieben. Ein explizites Zoomlimit 1 wird
  respektiert, dann erscheint das vollständige Bild ohne Vergrößerung.
- Fragen und Dialoge behalten Vorlesen/TTS; ungewöhnlich lange Autoren-Texte
  dürfen in ihrem kleinen Hinweisbereich separat gerollt werden. Der Spielbereich
  selbst hat keinen vertikalen Seitenscroll. Steuerungs- und Hilfsmöglichkeiten
  bleiben vollständig verfügbar. Speicherformate/Level-ID/Spielregeln unverändert.
- Keine künstlichen Vergrößerungswerte für Figuren oder geänderten Trefferregeln.
  Fangspiel misst weiterhin die tatsächlichen Rects von Ziel und Ball.
- Responsive Quellcode-Prüfung mit kurzen/hohen Quer-/Hochformaten, CSS Grid,
  Container Query, tatsächlichen Bühnenmaßen, Bedienflächen und vorhandenen
  Touch-/Tastatur-/Gamepad-Wechseln. Technischer Test
  `node tools/adventure/layout-geometry.cjs` prüft Bildverhältnis, Vollbildzoom,
  exakte Pan-Grenzen, Ankererhalt und Zoomlimit in 350×640, 670×270, 1250×720.
  Angular Build und Lint prüfen auch Templates, Stile und Schema-Kompatibilität.
  Ein zusätzlicher lokaler CSS-DOM-Browser-Test ist hier nicht ausführbar:
  Der Chromium-Launcher meldet, dass die eigentliche Browser-Binärdatei fehlt.
  Keine visuelle Freigabe und kein manueller Spieltest vorgetäuscht; der
  Eigentümer prüft die Produktivfassung.
