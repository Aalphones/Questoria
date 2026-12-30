# Direkte Kartensteuerung

Abnahme der sieben Kartenprofile auf Quellcode-Ebene: Das bisherige
MobileBoardDrag unterschied eine Scrollbewegung von einem nur nach oben/links
zulässigen Karten-Drag. Der Desktop-Pfad verwendete natives HTML-Drag mit
ausschließlich Reihen-Drop; Tinte, einzelne Energie-/Entwicklungsziele und
Ablage waren nicht über alle Eingabegeräte konsistent bedienbar.

- Eigener Karten-Pointerdrag für Maus, Touch und Stift in **jeder Richtung**.
  Die Karte ist der Handle (touch-action:none). Die Hand wird separat über
  erreichbare 44px-Pfeile oder Scrollleiste/Hintergrund geblättert.
- Der Resolver nimmt ausschließlich die vom bestehenden Regelkern erlaubten
  Züge. Gwent/Reihen/Ausdauer in eigene freie Reihen, Kreaturen auf die Bank,
  Energie und Entwicklungen direkt auf die richtige Kreatur, Tinte ins
  Tintenfass, Snap an eigene Orte, Ablageprofil auf Ablage oder Siegel.
  Ein absichtlich gewähltes gegnerisches Wirkungsziel ist nur bei einem
  autorisierten Zielzug gültig. Eine leere oder gegnerische Fläche wird nicht
  in einen anderen Zug umgedeutet.
- Bei einer noch offenen Zielwahl bleibt die Auswahl stehen, der Zug wird
  nicht gebucht. Falsche Drops, zweiter Pointer, verlorene Capture und
  Pointer-Abbruch werden verworfen. Ein echtes Kartenbild am Finger zeigt
  per grünem Haken, gelber offener Wahl oder rotem Kreuz den Dropstatus.
  Ein gültiger Drop darf genau ein Kommando auslösen; ein daraus entstehender
  synthetischer Klick wird unterdrückt. Antippen, Tastatur und Gamepad
  bleiben vollständig nutzbar.
- Hochformat, Querformat und Desktop behalten die jeweiligen Stage-Layouts.
  Bei einer Hand ohne legalen Spielzug erscheint die tatsächlich mögliche
  Aktion ("Ziehen", "Aufdecken" oder Zugende). Der direkte Einzelspielmodus
  benutzt dieselbe Komponente; kein zweites Eingabe-System.

Regel-, Replay- und Savegame-Implementierungen wurden nicht geändert. Die
technischen Eingabeproben prüfen alle sieben vorhandenen Regelprofile, die
tatsächlichen legalen Züge, freie diagonale Pointerbewegung, Tap, einzigen
Commit, ungültigen Drop, Mehrfingereingabe, Capture-Verlust, Abbruch und
Listener-Aufräumen. Keine Prod-Spieltests durchgeführt.
