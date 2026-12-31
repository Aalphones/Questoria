# Phase 12 · Das Spiel passt an

## Kontext

[Kontrakt und Regeln](README.md) · A/services/{data-context,data-draw,run-store.service,savegame-codec,content.service,learning-log.service,learning-origin}.ts, A/features/episode/{episode,episode-run,resolve-data}.ts, A/ui/question-strip/, [ADR-031](../../../decisions/031-spielstandrevisionen.md), [ADR-034](../../../decisions/034-spielstand-und-konflikte.md), `docs/conventions/{angular,typescript,css}.md`.

## Umsetzung

- [x] `A/services/learning-adapt.ts`: reine Funktionen `stageFor(recent, rule)`, `dueObjectives(state)`, `filterEntries(entries, stages, needed)` nach den Regeln der README.
- [x] Beim Start eines neuen Laufs mit `data_pool_ids` den Lernstand laden und je Lernziel Stufe und fällige Wiederholung bestimmen. Ergebnis im Lauf speichern (`StoredRun`/`SavegameRun`, optionales Feld `stages: Record<objective_id, 1|2|3>`), beim Fortsetzen nie neu rechnen. `readRun` und Reducer wie beim Feld `taskSets` aus M3d Phase 8 ergänzen.
- [x] Ziehung: Poolinhalt (Standard oder Aufgabensatz) vor `draw` filtern. Reicht er nicht, auffüllen; `DrawState.remaining` darf nie auf herausgefilterte IDs zeigen.
- [x] Hilfe: `help_text` mit Vorlese-Knopf in `question-strip`, auf Stufe 1 sofort, sonst nach dem ersten Fehlversuch. Kein Einfluss auf Sterne.
- [x] Ergebnisse senden `stage`.

## Abnahmekriterien

- [x] Nach Umplanung vom 30.12. die drei Stufenfälle per Probeskript sowie Frontend-Lint und Build prüfen.

## Report-Back

30.12.2026, complete. Vier direkte Treffer aus fünf ergaben Stufe 3, einer aus drei Stufe 1. Die feste Stufe 1 blieb trotz fünf Treffern erhalten. Frontend-Lint und Build erfolgreich. Kein Browserlauf und keine Probewelt.
