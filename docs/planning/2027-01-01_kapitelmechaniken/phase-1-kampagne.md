# 1 · Einstieg ohne Scheinkampf

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [M01–05 und M15](kapitel.md). `HeroRpgRules::check` prüft die Deckung von Weltkatalog und Begegnungen und fordert für referenzierte Hauptmissionen außerhalb von Truhen einen Kampf. `SquadRules::config` und `squad.rules.ts:prepare` erwarten Startfiguren. `prepare` legt diese sofort auf Stufe 1 an und verlangt ein nichtleeres Team. `hero-rpg.rules.ts:rpgCampaign` nutzt bereits `services/progress.rules.ts:nodeStates` und `stageStates`. Optionale Missionen blockieren den Weg nicht.

## Umsetzung

- [ ] [Gemeinsame Kerne und MCP-Vertrag](kerne-und-mcp.md) anwenden. Gemeinsame Bühne aus SceneLayerView, Kamerafunktionen und Bühnenobjekten ableiten. Eingabekontext und MCP-Profilbeschreibung an zwei Verbrauchern zeigen.

- [ ] In `hero_rpg_config` eine optionale `campaign_policy` mit `mode: mixed` und `roster_after_node: {map_id,node_id}` ergänzen. Im Mischmodus pro Hauptmission `encounter: story | battle` verlangen. Story verbietet Kämpfe, battle verlangt mindestens einen. Die bisherige Pflicht bleibt ohne Profil. `HeroRpgRules.php` prüft bekannte notwendige Freischaltung ohne Kampf, keine früher erreichbare Begegnung, mindestens eine spätere Pflichtbegegnung, unveränderte Kataloggleichheit und vollständige Referenzen. Fehler am konkreten Missionspfad. `SquadRules.php` behält die Startfigurenpflicht.
- [ ] `ContentReader.php`, `models/world-progress.types.ts`, `services/catalog.rules.ts`, `features/hero-rpg/hero-rpg.types.ts` und `hero-rpg.rules.ts` um `rosterUnlocked` ergänzen. Aus der referenzierten abgeschlossenen Pflichtmission ableiten. Vorher kein Aufruf von `prepare`, keine Teamvorschau, Ausrüstungsnamen oder leeren Kampfstatistiken. Den Zugang zur Kampagne und Inventar ohne Spoiler erhalten. Direkte Aufrufe, Vorbereitung, Training und Speichern in `services/world-actions.ts` gleich behandeln.
- [ ] Nach Abschluss von M02 die Startfiguren mit der bestehenden Initialisierung verfügbar machen. Keine leere Kaderstruktur und keine neuen Kopien beim Wiederholen. In `hero-rpg.ts/.html/.scss` zeigt die Missionsvorschau nur tatsächlich vorhandene Wellen. „Weiter“ bevorzugt die nächste offene Pflichtmission. M15a und M15b als getrennte optionale Knoten zwischen M14 und M16. Der direkte Einstieg folgt denselben Sperren wie der Hub.
- [ ] `features/episode/episode.ts` und `services/reward.rules.ts:completeMission` für die Kette Dialog → Erkundung → Hilfe → Enthüllung → Rückkehr in den Hub verwenden. Keine Ersatzkämpfe, keine als freiwillig getarnten Pflichtlevel. Zivile Einträge bleiben Sammlung. Das letzte Hauptlevel im Kapitel bleibt Boss, die Truhe hat ihren eigenen Knoten.
- [ ] Bei `InputModeService` die bestehende Moduserkennung erhalten. Die Bedienregeln am Hub, Kartenpfad, Dialog, Suche, Interaktion und Pausenmenü umsetzen. Vorhandene Fokusnavigation für noch nicht erreichbare Schaltflächen benutzen. Autorenbeispiel für alten und gemischten Einstieg ergänzen. Beim Releasewechsel schützt `keepsHeroRoster` weiterhin bezahlte Stufen, Ränge und Gegenstände. Eine neue Einstiegssperre darf einen bestehenden Kader nicht unzugänglich machen. Die Architekturentscheidung für optionale V2-Profile in `docs/decisions/068-kapitelprofile.md` festhalten, Nummer vor Umsetzung abgleichen.

## Abnahmekriterien

- Die beiden Varianten aus [Phase 1 der MCP-Abnahme](kerne-und-mcp.md#abnahme-je-station) verwenden dieselbe Kernfunktion. Die zweite Variante lässt sich ausschließlich über die dokumentierten Daten verändern und in der Vorschau prüfen.

- M01, M02 und M04 sind verpflichtend und ohne Kampf validierbar. Ein fehlender Kampf in M03 und ein anders zusammengesetzter Heldenkatalog werden abgelehnt. Alte RPGs behalten ihr bisheriges Verhalten.
- Nach Abbruch vor dem Speichern von M02 bleibt der Kader gesperrt. Nach bestätigtem Abschluss und erneutem Laden stehen genau zwei Startfiguren auf Stufe 1 bereit. Spielstand und Hub zeigen denselben Zustand.
- M16 und der Kapitelabschluss sind ohne beide M15-Knoten erreichbar. Nachholen in beliebiger Reihenfolge bleibt möglich. Die erste Vorschau umfasst Einstieg, Freischaltung und Rückkehr.

## Report-Back
