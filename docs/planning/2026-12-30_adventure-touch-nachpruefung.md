# Smartphone-Nachprüfung der Abenteuer-Mechaniken

Basis: 2907ae3, integrierter Vollbild-/Eingabemodus-Stand. Kontrolliert wurden
Jump & Run, Boden-/Flug-/Trupp-Runner, Wimmelbild, Fangspiel und Zaubergesten.
Kein neues Grafikdesign und keine Änderungen an bereits positiv getesteter
Runner-Physik, Streckenanimation, Leveldaten oder Spielfortschritt.

## Tatsächlich festgestellte und korrigierte Schwachstellen

- Runner: Schwieg ein Browser bei setPointerCapture mit einer Ausnahme,
  wurde vorher die vollständige Wischgeste verworfen. Ein Pointer-Tracker
  verarbeitet dieselbe Wisch-/Tippbewegung nun unabhängig vom Capture auf
  Fensterebene, auch außerhalb der eigentlichen Spielfläche. Maximal ein
  Fahr-/Sprungbefehl je Geste, keine Aktion aus abgebrochenen Eingaben.
  Pause und Routenwechsel löschen gehaltene Zeiger und deren Capture.
  Kurzfeedback nach einem Treffer/Fund bleibt 1,1 Sekunden statt bis zur
  nächsten Aktion dauerhaft über dem Spiel.
- Zaubergeste: Die SVG-Zeichenfläche kann im Querformat seitliche, im
  Hochformat obere/untere Letterbox-Ränder haben. Nur der sichtbare
  quadratische Zeichenteil akzeptiert einen Startpunkt (mit sechs
  CSS-Pixeln Toleranz am Rand). Ausschalten des Displays, Tabwechsel,
  Größenwechsel und Öffnen des Pausenmenüs brechen nur den aktuellen
  unvollendeten Strich ab; bereits korrekt gezeichnete Striche bleiben.
- Fangspiel: Der sichtbare Ball bleibt gleich groß, seine berührbare Fläche
  wächst um 14 CSS-Pixel je Seite, ohne Trefferlogik oder Flugbahn anzutasten.
  Tab-/Sichtbarkeitswechsel, Größenänderung, Pause und Capture-Verlust
  beenden nur den gehaltenen Ball; er kehrt ohne Wurf/Versuch an seinen
  Start zurück. Der echte zugängliche Wurfknopf bleibt vorhanden.
- Wimmelbild: Die zuvor vorhandene Fensterreserve verarbeitete nur das
  Loslassen, nicht die Bewegung bei fehlendem Capture. Fenster-Move/-Up
  verarbeiten jetzt denselben Zeiger, auch bei außerhalb geführter Geste.
  Start in der Spielfläche verhindert native Scroll-/Zoomgesten, auch
  wenn das jeweilige Level Zoom deaktiviert. Pause, Sichtbarkeitswechsel,
  Rotation/Größenwechsel und Routenwechsel räumen alle Zeiger und
  Capture-Zuordnungen ab; kein versehentlicher Fund, keine falsche
  Fehlwertung danach.

## Überprüfte unveränderte Eigenschaften

Die Vollbildbühne der Jumps, Runner, Fangspiel, Zauber und Bildsuchwelt sowie
die kompakte HUD-Gestaltung sind im untersuchten Stand bereits vorhanden.
Jump & Run besitzt getrennte gehaltene Eingabequellen, Controller-Neutralstellung,
Sprungpuffer, Auto-Lauf, Touch-/Controller-Umschaltung und Fensterreserve.
Virtuelle Bewegungssteuerung in Jump & Run/Runner bleibt automatisch
ausgeblendet, wenn Tastatur beziehungsweise Standard-Controller benutzt
werden. Die notwendigen Zauber-, Hilfs-, Fund- und Wurfaktionen sind keine
redundanten Richtungstasten und bleiben sichtbar. Kein zusätzliches
Browser-Fullscreen oder Sensorzugriff.

Technische Tests: `node tools/adventure/touch-audit.cjs` (tatsächlicher Runner-
Tracker mit fehlendem Capture, Doppelauslösung, Ende außerhalb, simultanen
Pointern, Abbruch, Capture-Aufräumen; Hit-Geometrie der sichtbaren SVG-Fläche
im Hoch- und Querformat); vorhandene mobile-input, input-mode und
layout-geometry Tests. Keine manuellen Spieltests, keine Produktivänderungen.
