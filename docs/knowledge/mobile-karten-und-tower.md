# Smartphone-Steuerung: Karten, Einzelspiel, Tower Defense

## Konkrete Probleme und Änderungen

- **Kartenduelle (Reihen/Ausdauer/Siegel, auch Einzelspiel):** HTML Drag-and-drop
  funktioniert auf Touchscreens nicht zuverlässig; Zeigergesten wählen nach
  Schwellwert die Karte und prüfen das tatsächlich berührte Ziel erst beim
  Loslassen. Horizontale Handkarten-Swipes scrollen weiterhin nativ. Im kurzen
  Querformat ist die Hand eine vertikale Leiste; nach links wird gezogen,
  vertikal gescrollt. Antippen von Karte, Reihe, Gegner oder Ablage bleibt
  eine vollständige Alternative, einschließlich Tastatur/Controller.
  Die direkte Arena behält die nötigen Felder sichtbar, statt Ziellisten
  voller Duplikate anzuzeigen. Nur besondere Aktionen (Energie, Sternpunkte,
  ungeschützter Gegner) stehen zusätzlich als Knöpfe bereit.
- **Tower Defense:** Figur aus der horizontalen Leiste nach oben in ein Feld
  ziehen, im kurzen Querformat aus der vertikalen Leiste nach links. Auswahl
  per Tap und anschließender Tap auf die Kachel bleibt gleichwertig. Die
  Platzierungsregeln prüfen Kosten, Untergrund, Cooldown und Belegung erneut
  beim Loslassen. Die Leiste enthält Start/Pause, Tempo, Sammeln und Entfernen
  und bleibt im Hochformat am erreichbaren Rand. Hilfetext ist ausklappbar,
  Vorrat/Welle/Leben sind kompakte Statuschips. Portrait-Kacheln erhalten
  unabhängig von der Anzahl Bahnen eine begrenzte Höhe, damit breite Bahnen
  keine riesigen Zellen verursachen.
- Touchflächen mindestens 44 CSS-Pixel, safe-area-Padding, keine globale
  Sperre von Scroll oder Zoom. Trays behalten die native Swipe-Achse;
  auf Spielfeld und restlicher Umgebung bleiben Pan/Zoom verfügbar.
  Auf extrem kleinen Bildschirmen können volle Bretter weiterhin scrollen,
  statt kleine nicht bedienbare Trefferflächen zu erzeugen.

## Zeigerzustand

Gemeinsamer lokaler `MobileBoardDrag`: Ein primärer Touch-/Pen-Zeiger,
12-Pixel-Schwelle, Achsen-Arbitration, Pointer Capture mit dokumentweitem
Fallback, nur ein Commit bei gültigem Treffer. Horizontal-/Vertikalswipe
löst keinen Spielzug aus. Verlassen des Spielfelds, Pointer-Cancel, Capture-
Verlust, zweiter Finger, unsichtbares Dokument, Fensterwechsel oder Destroy
verwerfen die Geste. Ein neuer tatsächlicher Tap wird nicht vom abgesicherten
Folgeklick einer alten Drag-Geste verschluckt. Der visuelle Ghost ist
pointer-events-frei. Keine Sensor-API und keine Änderung am Spielstandformat.

Technische Verifikation: Angular-Compiler, ESLint sowie temporärer
synthetischer Zeigerereignis-Probe für Tap, Scroll, Drag/Commit, Abbruch,
Multitouch, verlorenes Capture, Loslassen außerhalb und Destroy. Kein Gerätetest.
