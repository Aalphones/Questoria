# 1 · Einstieg ohne Scheinkampf

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [M01–05 und M15](kapitel.md). `HeroRpgRules::check` prüft die Deckung von Weltkatalog und Begegnungen und fordert für referenzierte Hauptmissionen außerhalb von Truhen einen Kampf. `SquadRules::config` und `squad.rules.ts:prepare` erwarten Startfiguren. `prepare` legt diese sofort auf Stufe 1 an und verlangt ein nichtleeres Team. `hero-rpg.rules.ts:rpgCampaign` nutzt bereits `services/progress.rules.ts:nodeStates` und `stageStates`. Optionale Missionen blockieren den Weg nicht.

## Umsetzung

- [x] [Bühne und Aktionssteuerung aus 0](phase-0-erzaehlen.md) im Hub und beim Übergang zum Kampf verwenden. Mit Paket 2 dieselben Kaderdaten und Freischaltungsregeln nutzen.

- [x] In `hero_rpg_config` eine optionale `campaign_policy` mit `mode: mixed` und `roster_after_node: {map_id,node_id}` ergänzen. Im Mischmodus pro Hauptmission `encounter: story | battle` verlangen. Story verbietet Kämpfe, battle verlangt mindestens einen. Die bisherige Pflicht bleibt ohne Profil. `HeroRpgRules.php` prüft bekannte notwendige Freischaltung ohne Kampf, keine früher erreichbare Begegnung, mindestens eine spätere Pflichtbegegnung, unveränderte Kataloggleichheit und vollständige Referenzen. Fehler am konkreten Missionspfad. `SquadRules.php` behält die Startfigurenpflicht.
- [x] `ContentReader.php`, `models/world-progress.types.ts`, `services/catalog.rules.ts`, `features/hero-rpg/hero-rpg.types.ts` und `hero-rpg.rules.ts` um `rosterUnlocked` ergänzen. Aus der referenzierten abgeschlossenen Pflichtmission ableiten. Vorher kein Aufruf von `prepare`, keine Teamvorschau, Ausrüstungsnamen oder leeren Kampfstatistiken. Den Zugang zur Kampagne und Inventar ohne Spoiler erhalten. Direkte Aufrufe, Vorbereitung, Training und Speichern in `services/world-actions.ts` gleich behandeln.
- [x] Nach Abschluss von M02 die Startfiguren mit der bestehenden Initialisierung verfügbar machen. Keine leere Kaderstruktur und keine neuen Kopien beim Wiederholen. In `hero-rpg.ts/.html/.scss` zeigt die Missionsvorschau nur tatsächlich vorhandene Wellen. „Weiter“ bevorzugt die nächste offene Pflichtmission. M15a und M15b als getrennte optionale Knoten zwischen M14 und M16. Der direkte Einstieg folgt denselben Sperren wie der Hub.
- [x] `features/episode/episode.ts` und `services/reward.rules.ts:completeMission` für die Kette Dialog → Erkundung → Hilfe → Enthüllung → Rückkehr in den Hub verwenden. Keine Ersatzkämpfe, keine als freiwillig getarnten Pflichtlevel. Zivile Einträge bleiben Sammlung. Das letzte Hauptlevel im Kapitel bleibt Boss, die Truhe hat ihren eigenen Knoten.
- [x] Bei `InputModeService` die bestehende Moduserkennung erhalten. Die Bedienregeln am Hub, Kartenpfad, Dialog, Suche, Interaktion und Pausenmenü umsetzen. Vorhandene Fokusnavigation für noch nicht erreichbare Schaltflächen benutzen. Autorenbeispiel für alten und gemischten Einstieg ergänzen. Beim Releasewechsel schützt `keepsHeroRoster` weiterhin bezahlte Stufen, Ränge und Gegenstände. Eine neue Einstiegssperre darf einen bestehenden Kader nicht unzugänglich machen. Die Architekturentscheidung für optionale V2-Profile in `docs/decisions/068-kapitelprofile.md` festhalten, Nummer vor Umsetzung abgleichen.

## Abnahmekriterien

- Die beiden Varianten aus [Phase 1 der MCP-Abnahme](kerne-und-mcp.md#abnahme-je-station) verwenden dieselbe Kernfunktion. Die zweite Variante lässt sich ausschließlich über die dokumentierten Daten verändern und in der Vorschau prüfen.

- M01, M02 und M04 sind verpflichtend und ohne Kampf validierbar. Ein fehlender Kampf in M03 und ein anders zusammengesetzter Heldenkatalog werden abgelehnt. Alte RPGs behalten ihr bisheriges Verhalten.
- Nach Abbruch vor dem Speichern von M02 bleibt der Kader gesperrt. Nach bestätigtem Abschluss und erneutem Laden stehen genau zwei Startfiguren auf Stufe 1 bereit. Spielstand und Hub zeigen denselben Zustand.
- M16 und der Kapitelabschluss sind ohne beide M15-Knoten erreichbar. Nachholen in beliebiger Reihenfolge bleibt möglich. Die erste Vorschau umfasst Einstieg, Freischaltung und Rückkehr.

## Report-Back

### Umsetzung 02.01.2027 (Station 1+2, teilweise belegt)

- **Gemeinsame Funktion:** `HeroRpgRules::mixed` (Serverprüfung am Missionspfad), `rosterUnlockMission`/`isRosterUnlocked`/`rosterReady` in `hero-rpg.types.ts` und die Prüfung in `world-actions.ts` (`hero_prepared`, `run_saved.heroRoster`). Nutzer: Hub (`hero-rpg.ts/.html`), `world-config.resolver.ts` über `rpgMissionAvailable`, `reward.rules.ts:completeMission` (setzt `rosterUnlocked`), `catalog.rules.ts` (trägt `rosterUnlocked` als Mission-ID), `ContentReader.php` (liefert `encounter` und `rosterUnlocked`). Hub und Kampf nutzen `ActionOwnership` aus `scene-media/action-input.ts` (`focus` bzw. `battle`), `StagePause` bleibt im Kampf.
- **Geänderte Datenfelder:** `world.hero_rpg.campaign_policy` (`mode`, `roster_after_node`), `mission.encounter`, abgeleitet `world.hero_rpg.rosterUnlocked` (Mission-ID) und `worldProgress.rosterUnlocked` (boolean). Ohne Profil bleibt alles beim Alten.
- **Belege:** `tools/squad/run.cjs` prüft, dass `hero_prepared` vor Abschluss abgelehnt wird (`requirement`), nach Abschluss genau die Startfiguren auf Stufe 1 entstehen, Wiederholen keine Kopien erzeugt und ein bestehender Kader trotz Sperre zugänglich bleibt; `tools/squad/probe.php` weist fehlende `encounter`, Kampf in `story`, fehlenden Kampf in `battle`, frühere Begegnung, falsche Freischaltungsmission, abweichenden Katalog und unbekannte Material-ID am jeweiligen Pfad ab und akzeptiert ein altes Profil weiter.
- **Abgewiesenes Gegenbeispiel:** Kampfbegegnung in M02 (`encounter: story` mit `squad_battle`) → `invalid_value` am `/mission/m02/events`; Freischaltungsknoten auf `battle` → `invalid_value` am `/mission/m02/encounter`; unbekannter Knoten → `missing_reference` an `/world/w/hero_rpg/campaign_policy/roster_after_node`.
- **Bestätigte Revision/Vorschau:** kein Live-MCP-Lauf und keine Vorschau in einer Zielwelt; es wurden nur neutrale Laborproben ausgeführt.
- **Offen:** Der Live-MCP-Nachweis der beiden Varianten (alter und gemischter Einstieg) über `apply_changes`/`validate_draft`/`preview_draft` steht aus. Die Kapitelinhalte (M01/M02/M04/M15a/M15b/Truhe) selbst gehören nicht zu dieser Station. Die vollständige Sitzungs-/Preset-Anbindung der Erzählbühne bleibt wie in Phase 0 beschrieben offen.
