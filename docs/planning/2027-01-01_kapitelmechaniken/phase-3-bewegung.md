# 3 · Greifen, Schwingen und Ziehen

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [R05–07, R11–14, R22, M04, V14](kapitel.md), `docs/planning/2027-01-01_platformer-physics-profile.md`, `tools/platformer/physics-pilot.json`. Der bestehende Bewegungscontroller hält Sprungpuffer und die kurze Absprungfrist an Kanten. Rapier simuliert Gegenstände. `platformer/dynamic-profile.ts:platformerSpec` und `PlatformerPhysicsRules.php` schließen kinematische Körper aus. `dynamic-replay.ts` kennt Schubimpulse. Der Seiltyp in `services/physics/physics-types.ts` verbindet Körper beim Aufbau. Die Spielfigur ist kein solcher Körper.

Heikel ist nur die Kopplung im selben Physikschritt. Die Bewegung eines tragenden Ankers, die Kontaktkorrektur der Figur und der Gegenimpuls müssen aus demselben Zustand stammen. Getrennte nachträgliche Korrekturen können durch Wände ziehen oder Energie zuführen.

## Umsetzung

- [ ] [Gemeinsame Kerne und MCP-Vertrag](kerne-und-mcp.md) anwenden. Rapier, Bewegung und Kontakte gemeinsam halten. Klettern, Schwingen und Zug mit lokalen Ansatzpunkten aus denselben Daten konfigurieren.

- [ ] `platformer.physics_profile.version: 2` neben Version 1. `world`, `art`, `contact_sounds` übernehmen. Ergänzen um `movement` mit erlaubten Aktionen, `grips`, `anchors`, `paths`, `switches` und `exits`. Eindeutige IDs, Positionen lokal am Körper oder in Weltmetern, halber Meter je Kachel, Y nach unten, feste Schritte mit 60 Hz. In `LevelRules.php`, `LevelReach.php`, `LevelRoutes.php`, `PlatformerPhysicsRules.php`, `dynamic-profile.ts` und `level.ts` Erreichbarkeit mit Griffkanten und Ein-/Ausstiegen prüfen. Lange Türme in verbundene Abschnitte innerhalb bestehender Kartenmaße teilen.
- [ ] `platformer/controls.ts`, `physics.ts`, `platformer-game.ts` und neue `grapple.ts` um exklusive Zustände Boden, Luft, Hang, Klettern, Schwung und Zug erweitern. Griffe an Leitern, Flächen, Seilen und bewegten Körpern nur bei passender Richtung und freiem Übergang. Sprung übernimmt Bewegung des Trägers. Kein Ausdauerzwang. Sichtbare nächste Griffe und Landepunkte in `camera.ts` vertikal vorhalten, beim Richtungswechsel weich folgen. Keine erzwungene Vorwärtsfahrt.
- [ ] Feste, mitfahrende und ziehbare Anker nur in Reichweite mit freier Sichtlinie. Aktuellen Kandidaten halten, solange erreichbar und in gleicher Eingaberichtung. Sonst Richtung vor Entfernung, dann stabile ID. Vor Eingabe genau einen markieren. Ein Druck verbindet, erneuter Druck löst. Beim Zuganker zieht Halten, Loslassen stoppt Zugkraft. Optionaler Schalter ersetzt Halten. Abseilen per unten am tragenden Seil. Zustandswechsel zuerst alte Bindung lösen. Bei blockiertem Seilweg, Bruch oder Zielverlust sicher freigeben.
- [ ] In `dynamic-layer.ts` vorhandene Körperposen und Kontaktgeometrie verwenden. Frei berechnete Bewegung relativ zum Anker nur bei gespanntem Seil radial begrenzen. Auswärtsgeschwindigkeit entfernen, Tangente und Ankerbewegung einmal übernehmen. Korrektur entlang der gesamten Strecke auf Kollision prüfen, bei unlösbarem Kontakt lösen. Begrenzter Gegenimpuls am tatsächlichen Ansatzpunkt für dynamische Träger, massenabhängiger Zug per `PhysicsAction`. Kinematische Pfade über `kinematicTarget`. Kontaktabfrage und Rendern greifen auf dieselben Endpunkte zu. Seilgrafik, Glanz und Kontaktklang folgen `platformer-renderer.ts` und `services/physics/contact-feedback.ts`. Die optionale Längen- und Schwerkraftdemo nutzt einen isolierten Übungsabschnitt.
- [ ] In `dynamic-replay.ts` Eingabeänderungen mit Tick, Richtungen und Aktionsflanken in Version 2 speichern. Derselbe Schritt verarbeitet Eingaben bei Lauf und Wiederaufbau. Hash schließt Profile, Kartenform und Anker ein. Bei der Wiederaufnahme weder ungeprüfte Posen noch beliebige Kräfte übernehmen. `climb-progress.ts` und `dynamic-layer.ts` sichern gemeinsam Figur, Bindung, Körper, Schalter, Tore, Pfadphase und Funde. Rücksetzpunkte sind sichere Standflächen, im Lauf ist exaktes Pausieren auch am Seil möglich. Beim Erreichen der Speichergrenzen am letzten vollständigen Punkt bleiben und Abschnitt neu anbieten, keine Teilstände.
- [ ] Profil und Eingabebeispiele dokumentieren. Zuerst ein kurzer Abstieg mit drei Ankern und Landung, danach Aufstieg ohne Seil, bewegter Träger und Zuglast. Freie Rückkehr auf beiden Wegen. Die Schwingprobe vor Ausbau der Verfolgung zeigen.

## Abnahmekriterien

- Die beiden Varianten aus [Phase 3 der MCP-Abnahme](kerne-und-mcp.md#abnahme-je-station) verwenden dieselbe Kernfunktion. Die zweite Variante lässt sich ausschließlich über die dokumentierten Daten verändern und in der Vorschau prüfen.

- Auch bei schnellem Doppeltipp oder Gerätewechsel höchstens eine Verbindung. Kein Wechsel durch eine Wand, keine zweite Beschleunigung beim Lösen. Ohne Eingabe wächst der Schwung an einem ruhenden Anker nicht von Umlauf zu Umlauf.
- Ein beweglicher Griff trägt die Figur. Ein schwerer Körper folgt langsamer als ein leichter. Gleiches Verhalten nach Unterbrechung und gespeicherter Wiederaufnahme am sicheren Punkt. Alte Sprünge, Magielevel und das V1-Druckplattenrätsel funktionieren weiter.

## Report-Back
