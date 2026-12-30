# Micro Rally – Implementierung nach Saschas Freigabe

Vorschlag 6da81fa6170846dce6ee0022eaa85efe, auf Basis Gesamtpaket ccbcee8e645fbb60e172535f8f70bb55b6be8eb4. Eigenständiges wiederverwendbares 2D/2,5D-Rennspiel, keine 3D-GLB-Laufzeit. Quellplan 2026-12-25_rc-rennspiel-konzept.md.

- Ein konfigurierbarer Renn-Eventtyp für Zeitfahrt und lokales Rennen gegen Regel-KI; Fahrzeugparameter, feste Simulationsschritte, Lenkung, Beschleunigung, Bremsung, Trägheit, Drift, Grip, Hindernisse, Boden-/Höhenbezug, Sprung, Pickups, Abkürzungen und Streckengrenzen. Feste diagonale/2,5D-Darstellung, mobile/Controller-/Tastatur-Eingabe, klare Navigation.
- Checkpoints in Reihenfolge, gültige Runde, Zeit/Rang, Ziel/Retry, wiederherstellbarer Spielstand, Missionsabschluss und bestehende Belohnungen. Neue Strecken und Fahrzeuge über Content statt Code. Drei verschiedene Beispiele. Anpassung zusätzlicher Modi und echter Werkstattprogression ggf. gesondert ausweisen.
- Registrierung in Eventloader, V2-Schema, MCP-Discovery, semantischer Validation, Savegame und Kartenicons, keine Änderung alter Events. Optional Nutzung desselben Kerns in Single-Game-Welten, ohne künstliche Karte/Mission. Keine separate neue Welt oder Medienaufträge.
- Technisch prüfen: Angular Build/Lint, PHP Syntax/Autorenvalidierung, deterministische Regel-/Speicherproben. Kein Agentenspieltest, kein eigenständiger Push/Deployment; Sascha rollt das gemeinsame Paket aus und spielt auf Prod.
