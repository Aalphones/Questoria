# Micro-Rallye und Strategie: gezielte Eingabe-Nachprüfung

An der bereits gut bewerteten Rallye bleiben Physik, Fahrmodell, Landschaft,
HUD, Spurassistent und virtuelle Bedienelemente unverändert. Ein konkretes
Browserproblem war weiterhin vorhanden: Fiel setPointerCapture aus, wurde
Gas-, Bremse-, Lenk- oder Spurgeste vollständig zurückgewiesen. Die Bedienung
nutzt jetzt die ursprüngliche Bedienfläche als geometrischen Bezug und
Fenster-Move/Up/Cancel als sichere Eingabegrenze. Mehrere Finger (Lenkung und
Pedal) bleiben getrennt. Pause, Eingabemodus-Wechsel und Pointer-Abbruch
setzen gehaltene Eingaben zurück und räumen Capture auf.

## Strategie (bestehender deterministischer Spielkern)

- Kartenpanorama/pinch/tap haben nun eigene robuste Pointer-Behandlung:
  Capture-Ausnahme, Release außerhalb, zweiter Finger, kleines
  Fingerzittern, Pause, Ausblenden, Größenwechsel und Routenwechsel lösen
  keinen falschen Bau-/Bewegungsbefehl aus. Maus, Tastatur-/Controller-
  fokussierte Buttons und Touch nutzen dieselben Befehle.
- Ein eigener ausgewählter Trupp bleibt beim Antippen eines Gegners
  ausgewählt und erhält einen normalen, legalen Bewegungsbefehl zu einem
  erreichbaren Feld in seiner bestehenden Angriffsreichweite. Ein Gegner
  muss nicht erst umständlich mit einem freien Nachbarfeld anvisiert werden.
  Das bestehende automatische Kampf-/Nächstzielverhalten bleibt maßgeblich;
  kein neuer Ziel-Lock, keine Änderung an Replays, Befehlsformaten oder
  gespeicherten Zuständen. Ein kurzer visueller Ring zeigt den angenommenen
  Bewegungs-/Bauauftrag direkt auf der Karte.
- Während einer kurzen lokalen Journal-Sicherung geht ein bewusst
  angetipptes Feld/eine Einheit nicht einfach verloren: ein letzter Auftrag
  wird nach erfolgreicher Sicherung einmal verarbeitet, wenn Auswahl und
  Baumodus noch übereinstimmen. Bei Pause, Fehler oder entfallender Auswahl
  wird der unverarbeitete Auftrag verworfen. Keine parallelen Änderungen
  am Zustand und keine ungesicherten angezeigten Bau-/Kampfsimulationen.
- Die Karte verwendet die tatsächliche Containergröße mit exakt
  unverändertem Rasterverhältnis anstatt starrer Viewport-Abzüge. Neue
  kleine Touch-Ansichten öffnen auf einer brauchbaren Rastergröße (wenn
  nötig Zoom). Eine 44-Pixel-Übersichtstaste zeigt sofort die ganze Karte.
  Pause und Schließen bleiben ≥44 CSS-Pixel, im Querformat auch
  Werkzeugkarten; unnötige Fließtexte erscheinen nicht dauerhaft, längere
  Anleitung ist aufklappbar, Produktions-/Trainingskarten zeigen
  vorhandene Einheitensprites und wesentliche Kosten. Bestehende eigene
  Pause ist korrekt (äußere immersive Pause ist für Strategie ausgenommen).

Technische Nachweise: `node tools/strategy/touch-probe.cjs` testet die
tatsächliche neue lokale Pointerklasse mit gescheitertem Capture,
Tap/Pan/Pinch/Sichtbarkeits-/Fokusverlust sowie das echte
Simulations-Command/Replay der gewählten Annäherungsposition.
`node tools/strategy/probe.cjs` bestätigt unveränderte deterministische
Platzierung, Kosten, Bewegung, Produktion, Training, Projektilsave und
Sieg/Niederlage. Angular ngc und Lint (kein zusätzlicher manueller
Spieltest, kein Rollout).
