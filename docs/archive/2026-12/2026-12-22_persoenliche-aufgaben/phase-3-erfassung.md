# Phase 3 · Ergebnisse im Spiel erfassen

## Kontext

[Kontrakt](README.md) (Routen) · A/features/episode/{episode,episode-run,resolve-data,resolve-event-config}.ts, A/services/{statistics.service,data-context,data-draw}.ts, A/models/{event-runtime,dynamic-data,content}.types.ts, A/routing/profile-chosen.guard.ts, A/services/draft-preview.service.ts, A/features/profile/, `docs/conventions/{angular,typescript,css}.md`.

`EpisodeRun.finish` kennt Ergebnis, Schritt, Runde und Zeit, aber nicht die Aufgabe. `episode.ts` kennt die aufgelöste Konfiguration. `outcome.answer` liefern `multiple_choice` (Index des ersten Tipps), `text_input` (erste Eingabe), `sorting` und `word_match`, nicht aber `number_line` und `image_search`. Die Spielstandsumme geht erst am Missionsende an den Server, ein Abbruch wäre damit unsichtbar. Gerade Abbrüche zeigen aber, was zu schwer war, deshalb wird je Aufgabe gemeldet.

## Umsetzung

- [x] `EpisodeRun`: Signal `lastOutcome` mit `{slot, step, round, outcome, durationMs}` setzen, nachdem der Schritt gesichert ist (`write` mit `result.ok`), nie davor. `durationMs` ist `performance.now() - startedAt`, höchstens 600000. Ein nachgeholtes Speichern über `retry` meldet genau einmal.
- [x] `A/services/learning-origin.ts`, reine Funktion `originsOf(event, episode, data, pools): {pool_id, entry_id}[]`. Für jede `$bind`-Referenz des Events den Schritt suchen, der `scope.name` ausgibt. Bei `generate` das Element über Wertgleichheit bestimmen (`selectField(entry, field)` gegen den gespeicherten Kontextwert), mit Index nur diesen Platz, sonst alle Plätze der Liste. Bei `compose` dessen Eingaben genauso auflösen. Doppelte entfernen. So bleibt der Spielstand unverändert und Fortsetzen nach Neuladen liefert dieselbe Herkunft.
- [x] `A/services/learning-record.ts`, reine Funktion je Aufgabentyp für `question`, `given`, `expected`: `multiple_choice` Beschriftung des ersten Tipps und der richtigen Antwort, `text_input` erste Eingabe und erste akzeptierte Antwort, `number_line` nur `target` als `expected`, übrige Typen `null`. Kein `@switch` über Typen im Gerüst, eine Typ-Tabelle wie `event-type-map.ts` verwenden.
- [x] `A/services/learning-log.service.ts` nach dem Muster von `StatisticsService`: Warteschlange in `questoria.learning.v1` je Profil, Versand sofort, erneuter Versuch beim nächsten Ergebnis und beim Laden des Profils in `profile-chosen.guard.ts`. Höchstens 200 offene Ergebnisse, älteste zuerst verwerfen. Bei 422 den Eintrag verwerfen und warnen, sonst behalten. Vorschau sendet und speichert nichts.
- [x] `episode.ts`: beim Start eines neuen Laufs `status: open` ohne Ergebnisse melden, nach jedem bewerteten Schritt das Ergebnis, nach `completion() === 'saved'` `status: completed`. Die Aufgabe über den letzten geladenen `resolvedEventState` mit gleichem `slot` zuordnen, weil `eventIndex` beim Melden schon weitergezählt ist.
- [x] „Mein Profil“ und Seite „Nutzer“: klein „Nr. 7“ (Profilnummer) mit einem Info-Knopf an der dort vorgesehenen Stelle. Text: „Diese Nummer nennst du Claude oder ChatGPT, wenn Aufgaben für diesen Nutzer angepasst werden sollen.“ Der Knopf ist mit Tastatur erreichbar.
- [x] `docs/code-map.md` ergänzen.

## Abnahmekriterien

- [ ] Die Referenzmission Rechenschatz und eine Mission mit ausgelagerten Aufgaben erzeugen je bewertetem Schritt eine Zeile mit richtiger Frage, Antwort, Versuchszahl und plausibler Dauer.
- [ ] Neuladen mitten in der Aufgabe, Offline-Spielen mit späterem Versand und Doppelklick ergeben keine doppelten und keine fehlenden Zeilen.
- [ ] Eine nach zwei Aufgaben verlassene Mission steht mit zwei Ergebnissen und `open` in der Datenbank.
- [x] Ein Ausfall der Route stört das Spiel nicht. `npm run lint` und `npm run build` sind grün.

## Report-Back

Umgesetzt am 29.12.2026, nicht ausgeliefert. Lint und Build sind grün. Die ersten drei Abnahmekriterien sind nicht im laufenden Spiel geprüft und deshalb offen.

Abweichungen und Grenzen:

- Die Kletterwerte stehen erst beim Abschluss des ganzen Levels fest. Ein abgebrochener Aufstieg liefert keine Tor-Zeilen, und `duration_ms` jeder Tor-Zeile ist die Dauer des Levels.
- Der gesicherte Kletterstand hat neu `gateMistakes`. Ältere Stände kennen das Feld nicht und zählen für schon gegangene Tore keine Fehlversuche.
- Auch das Vorlesen einer Memory-Karte zählt als `assisted`.
- Ein Neuladen mitten in der Aufgabe vergisst ein vorheriges Antippen des Lautsprechers (`mode` dann `read`), die Dauer zählt ab dem Neuladen.
- Das Nachsenden beim Laden des Profils sitzt in `profile-loaded.guard.ts`, die Datei heißt anders als im Plan.
- Die Profilnummer auf der Seite „Nutzer“ steht im Bearbeiten-Dialog, dort war die Stelle vorgesehen.
