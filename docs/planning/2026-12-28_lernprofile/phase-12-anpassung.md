# Phase 12 · Das Spiel passt an

## Kontext

[Kontrakt und Regeln](README.md) · A/services/{data-context,data-draw,run-store.service,savegame-codec,content.service,learning-log.service,learning-origin}.ts, A/features/episode/{episode,episode-run,resolve-data}.ts, A/ui/question-strip/, [ADR-031](../../decisions/031-spielstandrevisionen.md), [ADR-034](../../decisions/034-spielstand-und-konflikte.md), `docs/conventions/{angular,typescript,css}.md`.

## Umsetzung

- [ ] `A/services/learning-adapt.ts`: reine Funktionen `stageFor(recent, rule)`, `dueObjectives(state)`, `filterEntries(entries, stages, needed)` nach den Regeln der README.
- [ ] Beim Start eines neuen Laufs mit `data_pool_ids` den Lernstand laden und je Lernziel Stufe und fällige Wiederholung bestimmen. Ergebnis im Lauf speichern (`StoredRun`/`SavegameRun`, optionales Feld `stages: Record<objective_id, 1|2|3>`), beim Fortsetzen nie neu rechnen. `readRun` und Reducer wie beim Feld `taskSets` aus M3d Phase 8 ergänzen.
- [ ] Ziehung: Poolinhalt (Standard oder Aufgabensatz) vor `draw` filtern. Reicht er nicht, auffüllen; `DrawState.remaining` darf nie auf herausgefilterte IDs zeigen.
- [ ] Hilfe: `help_text` mit Vorlese-Knopf in `question-strip`, auf Stufe 1 sofort, sonst nach dem ersten Fehlversuch. Kein Einfluss auf Sterne.
- [ ] Ergebnisse senden `stage`.

## Abnahmekriterien

- [ ] Die drei Fälle (höher, tiefer, fest) sind mit einem Probeskript belegt. Fortsetzen nach Neuladen zeigt dieselben Aufgaben. Ohne Netz startet die Mission wie heute. `npm run lint` und `npm run build` grün.

## Report-Back
