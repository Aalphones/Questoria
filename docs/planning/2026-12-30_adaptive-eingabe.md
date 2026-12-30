# Adaptive Eingabe – Tastatur, Touch und Controller

Die zusätzliche Bildschirmsteuerung ist eine Alternative zu einer physischen
Eingabe, nicht die eigentliche Spieloberfläche. Ein Desktop mit primär
präzisem Zeiger startet daher ohne virtuelle Pfeile; ein Telefon mit
primär grobem Zeiger startet mit ihnen. Der Browser kann nicht verlässlich
feststellen, ob an einem Hybridgerät tatsächlich eine Tastatur vorhanden
ist. Darum wechselt der Modus nach einer echten Tasteneingabe, Berührung
oder einem Standard-Gamepad (Anschluss bzw. neuer Eingabeimpuls). Gedrückte
Tasten, Stickdrift und das Loslassen übernehmen nicht den zuletzt bewusst
gewählten Modus. Abziehen bringt den vorherigen Modus zurück; unbekannte
Controller-Mappings werden nicht fälschlich als unterstützt gewertet.
Das Spiel lädt nicht neu. Fokus, Spielstand und Level-ID bleiben erhalten.

* Jump & Run: virtuelle Lauf-/Sprungflächen und optionale Auto-Lauf-Bedienung
  je nach Modus. Tastatur wie bisher; Standard-Controller: Steuerkreuz/linker
  Stick links/rechts, A springt/gleitet, abwärts hält bewusst den Auto-Lauf
  an, Start pausiert. Das gemeinsame deterministische Eingabemodell verarbeitet
  gehaltene Knöpfe sowie Sprungpuffer. Nach Pause/Abziehen zuerst neutrale
  Stellung nötig. Magie, Leseknöpfe und Auto-Lauf-Moduswahl bleiben sichtbar.
* Boden-, Flug- und Trupp-Runner: virtuelle Steuertasten nur bei Touch
  (oder explizitem Wunsch); vorhandene Tastatur bzw. Standard-Controller
  nutzen dieselben Befehle. Ein Wechsel zu Touch darf nicht gleichzeitig
  einen gehaltenen Controller-Befehl auslösen. Start/Fortsetzen und
  Ergebnisaktionen bleiben sichtbar.
* Kleine dauerhafte, beschriftete Schaltfläche für den Fall, dass ein
  Desktop-Spieler mit Maus spielt oder ein ungewöhnliches Gerät benutzt:
  Bildschirmtasten immer anzeigen, unabhängig vom automatisch erkannten Modus.
* Fangspiel, Wimmelbild, Zauberspur, Dialoge, Puzzle-/Lern-/Baumechaniken:
  Ziele, Werkzeuge, Antworten und Aktionsschaltflächen sind keine redundanten
  virtuellen Richtungstasten. Sie bleiben sichtbar; eine vorhandene
  Tastatur-/Controller-Fokusnavigation ist ein zusätzlicher Zugang.
* Kurzes optionales haptisches Feedback für Touchsteuerung, Treffer/Zauber
  und Standard-Controller. Verfügbarkeit wird geprüft, reduzierte Bewegung
  respektiert, eng aufeinander folgende Impulse zusammengefasst. Fehlende
  Vibration blockiert nie das Spiel. Keine neuen Sensorberechtigungen.

`InputModeService` (root-scoped): `mode()`, `showTouchControls(gamepadSupported)`,
`touchOverride()`, `toggleTouchControls()`, `gamepad()`; nur Mechaniken mit
vollwertiger Tastatursteuerung dürfen das erste Argument der Anzeigeabfrage
(Standard-Controller-Unterstützung) auf true setzen. Service erkennt die
eingesetzte Eingabeart, die jeweilige Spielschleife verarbeitet die tatsächlich
unterstützten Befehle. `pulseHaptic(duration, pad?)` ist unabhängig verwendbar.

Technische Tests: `node tools/adventure/input-mode.cjs` (simulierte Anschluss-,
Abzug-, Touch-/Tastaturereignisse, Drift, Moduswechsel, optischer Fallback,
tatsächliche Controller-Lauf-/Sprung-/Stop-/Pausebefehle und Haptik), sowie die
vorhandenen `mobile-input.cjs`, `platformer-assist.cjs` und
`mechanic-feedback.cjs`. Keine manuellen Produktiv-Spieltests.
