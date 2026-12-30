# Drei eigenständige Welttypen – gemeinsame Infrastruktur

Saschas Entscheidung vom 30.12.2026: Abenteuer, Single-Game und Helden-RPG sind drei gleichberechtigte Welttypen; nie RPG als Untertyp einer Partiewelt. Vorschläge b30227eaaf4fa987bf8e9cb2e66b52e1 und b65264007bd3790d90541c4b81deff0e. Grundlage ist das lokale Git-Paket a89c451f61f7956d790fc0f37eeee549f36ce940.

## Gemeinsamer Vertrag
- V2-Weltdefinition: optionaler `world_type` (Standard adventure, neu single_game und hero_rpg); einmal bei Erstellung entscheiden, keine stille Umwandlung von bestehenden Welten. Getrennte typbezogene Konfiguration. Karten-/Kapitelpflicht für Abenteuer/RPG; keine Platzhalterkarten oder künstlichen Missionen für Single-Game. Normalisierte leere Kartenansicht nur für bestehende generische Reader-APIs.
- Galaxy, aktive Releasebindung, Session/Resume, bestehende gemeinsame Stadt, Inventar, Speicherung, genau-einmalige Vergabe und Rechte wiederverwenden. Eigenständige typbezogene Routen, UI und MCP-Discovery.
- Bestehendes Karten-/Kampf-Event (card_duel / squad_battle) wird nicht neu implementiert.
- Single-Game zuerst als direkt spielbares Kartenduell gegen Computer, frische Partie und garantierte Sieg-/Niederlagen-/Unentschieden-Belohnungen ohne spielerische Vorteile aus der Stadt. Statistiken und kosmetischer Fortschritt. Online-/lokaler Mehrspieler und weitere eigenständige Spielmodule sind nach Bedarf weitere Ausbaustufen.
- Helden-RPG: weltgebundener und versionierter Hero-Katalog, Hub für Heldensammlung, Teamformation, Ausstattung, Training und Rang; dieselbe Sammlung wie squad_battle, persistente Transaktionen auch außerhalb der Kämpfe, Kapitelkampagne und Boss-Level, keine erzwungenen Lernpassagen.
- Keine neue Beispielwelt-Produktion, kein manueller Spieltest und kein Rollout durch Dot. Codepaket übergeben; technische Schemata, Reducer, Savegame, Release/Navigation, Angular/PHP automatisch prüfen. Offene Abnahme klar dokumentieren.

## Aufteilung
1. Single-Game: gemeinsamer Welttypvertrag plus echtes Match-Modul, persistierte Ergebnisdaten, Stadt-/Kosmetikvergabe. Beispiele und Autoren-Discovery.
2. Helden-RPG: RPG-Hub plus Kampagnenzugriff, persistente Vorbereitungsaktionen, gemeinsame Heldenreferenzen, Autoren-/Datenvalidierung.
3. Integration: beide Routentypen, Katalog/Legacy, gemeinsame City-Regeln und Veröffentlichung; 32 Eventtypen bleiben kompatibel, Welttypen zusätzlich deklarieren.
