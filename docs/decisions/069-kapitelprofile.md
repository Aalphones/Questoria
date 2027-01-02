# 069 — Optionale Kapitelprofile für Helden-RPG und taktischen Kampf

Status: umgesetzt (Phasen 1 und 2 der Kapitelmechaniken, Stand 02.01.2027). Nummer 068 ist durch die Erzählbühne belegt.

## Entscheidung

Die neuen Spielweisen sind optionale, voneinander unabhängige Profile vorhandener V2-Ereignisse und des Welttyps `hero_rpg`. Ohne Profil gilt weiterhin der bisherige Ablauf samt Speicherform.

- **Gemischte Kampagne (`hero_rpg.campaign_policy`).** `mode: mixed` mit `roster_after_node: {map_id, node_id}` verlangt je Pflichtmission `encounter: story | battle`. `story` enthält keine `squad_battle`-Begegnung, `battle` mindestens eine. Vor dem Freischaltungsknoten liegt keine erreichbare Begegnung, die Freischaltung selbst ist eine Pflichtmission ohne Kampf, danach folgt mindestens eine Pflichtbegegnung. Der Kader wird aus der referenzierten abgeschlossenen Pflichtmission abgeleitet (`rosterUnlocked` in Weltantwort und Spielstand); bestehende Kader bleiben zugänglich. Vorher laufen weder `prepare` noch Team-, Ausrüstungs- oder Kampfwertvorschauen; Kampagne und Inventar bleiben ohne Spoiler erreichbar. Direkte Aufrufe, Vorbereitung, Training und Speichern prüfen dasselbe Recht in `world-actions`. `HeroRpgRules` prüft die Kampagne am konkreten Missionspfad, `SquadRules` behält die Startfigurenpflicht.
- **Taktischer Kampf (`squad_battle.tactics`).** `party` ist eine geordnete Besetzung bekannter eindeutiger Katalogmitglieder bis `team_size` mit erlaubten Aktionen je Figur; die freie Grundattacke bleibt immer enthalten. `once_per_encounter` sperrt benannte Aktionen nach einmaliger Nutzung in derselben Begegnung. `training: true` kennzeichnet freies Training aus eigenem Kader ohne Pflichtvergütung. Mit Profil wartet der Heldenzug auf Fähigkeit und Ziel; Basisschlag lädt 50, Spezialaktionen ab 100 und leeren die Ladung. `legalMoves` in `squad.rules.ts` ist die gemeinsame Quelle für Anzeige, Vorschau, Ausführung, Automatik, Gegner und Nachspielen. Der Storyeinsatz verwendet die Party und ändert das gespeicherte Wunschteam nicht. Gespeicherte Zugverläufe sind über `battleBinding` an dieselbe Begegnung gebunden.
- **Grenzen.** Team und Gegnerwellen umfassen bis zu sechs Plätze, je Figur bis zu sechs Ausrüstungssteckplätze bei weiterhin zwölf Katalogoptionen. Bestehende Vier- und Fünfplatzstände bleiben unverändert lesbar.

## Schema, Server und MCP

- `content.schema.json`: `hero_rpg_config.campaign_policy`, `mission.encounter`, `squad_battle_config.tactics`, Grenzen auf sechs.
- `HeroRpgRules::mixed` und `SquadRules::tactics` prüfen Referenzen, Größen und Kombinationen; `SavegameValidator` liest bis zu sechs Team- und Ausrüstungsplätze und das optionale Freischaltungsmerkmal.
- `mechanics.json` beschreibt Statuswerte, die beiden Profile `TacticsStory` und `TacticsTraining` sowie die Beispieloperationen `tactics_story` und `tactics_training`; `get_capabilities` und `get_schema` liefern sie über die vorhandene Profilauslieferung aus.
- `ContentReader` liefert `encounter` je Mission und `rosterUnlocked` im `hero_rpg`-Block.

## Folgen

- Alte Profile und Spielstände bleiben unverändert spielbar; ein Releasewechsel schützt weiterhin bezahlte Stufen, Ränge und Ausrüstung.
- Die Kapitel selbst (Miraculous, Rapunzel, Vaiana) sowie ihre Medien und Veröffentlichungen sind eigene Aufträge. Die neutralen Laborproben stehen unter `tools/squad/`.
- Offen bleiben die manuellen Ziel- und Tastaturproben auf echten Geräten sowie die Inhaltsbestätigung der Zahlenwerte (M03, M05, M10, M18 aus dem Plan).
