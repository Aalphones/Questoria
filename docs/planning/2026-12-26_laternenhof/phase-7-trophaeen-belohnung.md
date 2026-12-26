# 7 – Eigene Belohnung je Trophäe

## Kontext

[Vertrag und Abnahme](README.md), [ADR-057](../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md), [ADR-035](../../decisions/035-missionsergebnis-und-vergabe.md), [ADR-034](../../decisions/034-spielstand-und-konflikte.md), [Angular](../../conventions/angular.md), [PHP](../../conventions/php.md). Frontendpfade ab `frontend/src/app/`.

Bestand: `services/reward.rules.ts::completeMission` vergibt `first_clear_reward_ids` oder `repeat_reward_ids`, berechnet Sterne und hält den Bestwert in `progress[episodeId].stars`; Quittungen (`worldProgress.receipts`) verhindern doppelte Vergabe auch nach einem Synchronisationskonflikt. Phase 3 führt die gebuchten Mengen als `{ id, amount }` zur Ergebnisansicht.

## Arbeit und Abnahme

- [ ] Missionsfelder `second_trophy_reward_ids` und `third_trophy_reward_ids` (Verweise auf Vergabepakete) in Schema v2, `catalog.json`, `mechanics.json`, `MissionRule` und in der Missionsliste von `ContentReader::economy`. Ohne diese Ergänzung im Reader erreicht die Belohnung keinen Spieler.
- [ ] `completeMission`: Paket der Trophäe n genau dann buchen, wenn der Bestwert erstmals n erreicht oder überspringt und die Quittung `[welt, episode, "trophy", n]` fehlt. Ein Lauf kann beide auf einmal bringen. Bereits früher erreichte Trophäen werden nicht nachvergütet. Lagergrenze wie bei allen Paketen.
- [ ] Alle Leser der Vergabelisten prüfen und ergänzen: `features/episode/episode.ts` (Vorschau der Pakete), `services/base-view.rules.ts` und `idea.rules.ts` (wo gibt es Material), `features/collection/collection.ts` (Kartenquellen), `backend/src/Authoring/{MissionRewards,ProgressionValidator,EconomyCatalog,MissionYield}.php`. Die Trophäenpakete gelten als Zugabe: Der Pflichtpfad muss ohne sie aufgehen, Sammelziele dürfen nicht auf ihnen beruhen, Kartenerfolge dürfen sie als Quelle zählen. Bei unbewerteten Missionen lehnt die Prüfung die Felder ab.
- [ ] Banner zeigt die Belohnung bei Ziel 2 und 3, erreichte Ziele abgehakt. Das Ergebnis meldet neu gewonnene Trophäen samt Beute.
- [ ] Laternenhof: je Level zwei kleine Pakete, Wirtschaft mit `validate_draft` Stufe `full` nachrechnen; Vorlage und `JSON_SCHEMA_REFERENCE.md` nachziehen.
- [ ] Prüfen per Skript oder Probe: Erstlauf mit drei Trophäen, Lauf mit einer und späterer Verbesserung, Wiederholung ohne neue Trophäe, derselbe Abschluss zweimal aus dem Journal, volles Lager. Typecheck, Lint, Build, PHP-Syntax und -Stil.

## Report-Back
