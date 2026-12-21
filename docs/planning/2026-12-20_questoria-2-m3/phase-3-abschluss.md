# Phase 3 · Lauf, Abschluss und Vergabe

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · A/features/episode/{episode,episode-run}.ts, A/services/star.rules.ts, A/features/events/reward/, A/services/{progress,run-store,statistics}.service.ts, A/models/{event-runtime,game-state}.types.ts. completeWhenFinished ruft completeEpisode auf, runId entsteht je Instanz, RunStoreService.save kopiert nur ausgewählte Felder. Sterne und Statistik haben eigene Zwecke.

## Umsetzung

- [ ] ADR-035 für den laufbezogenen Ergebnis-Sammler und die Vertrauensgrenze anlegen. StoredRun und SavegameRun um runId, releaseId, stepRevision, typisierte Ergebnisse und offene Vergaben erweitern. startSeedFor, Lauf-ID und Versuchszähler in einem Start speichern. Vor erster Anzeige sichern. Bestehenden Lauf ohne ID genau einmal aufwerten. configure, startAt und Wiederaufnahme behalten ID und Seed. Expliziter Neustart erzeugt beides neu, Pause und Schrittwiederholung behalten beides.
- [ ] In A/services/mission-result.ts MissionResult mit episodeId, runId, releaseId, completed, retries, elapsedMs, collected und Ergebnissen je Schritt und Runde erfassen. EpisodeRun.finish akzeptiert bestehendes EventOutcome. Einmal je Schrittversion zählen. Pflichtziele als UND aus completed, correct eines bewertbaren Schritts, collected_at_least und elapsed_ms_at_most. Unbekannte oder fehlende Werte erfüllen kein Ziel. Selbstbestätigung ist kein correct. Ohne Ziele zählt das reguläre Episodenende.
- [ ] In A/services/reward.rules.ts complete_mission nur aus aktivem Lauf am Ende zulassen. Erfolg, Sterne, erledigte Mission, Story-Freigaben, Konten, Belege und run=null atomar. Erster Erfolg nur first_clear, spätere nur repeat. Schlüssel je Lauf, Stelle und Runde. Aktive Belege beim Abschluss durch abgeschlossene Mission und Paketnachweis ersetzen. Späte Ereignisse ohne passenden aktiven Lauf ignorieren. Abbruch zahlt nichts. Nicht erfüllte Ziele mit Begründung und neuem Versuch abschließen.
- [ ] Legacy-Karten als Anzeige und eindeutige Besitz-ID einbeziehen. Gleiche Karte aus Event und Paket nur einmal. Statistik mit derselben runId separat melden, niemals als Zahlungsquelle. Ergebnisansicht aus bestätigter lokaler Differenz aufbauen. Alte M2-Abschlüsse bleiben erledigt, für Migration Startausstattung in Phase 12 vorsehen. Dynamische Runden reservieren Vergaben bis zum erfolgreichen Abschluss.

## Abnahmekriterien

- [ ] Zweifaches finish, Reload am letzten Event, Abbruch, Neustart und echte Wiederholung liefern jeweils den vorgesehenen Saldo. Keine Sterne für bloße Bestätigung. Ein alter Story-Lauf beendet sich weiterhin.
- [ ] Mission, Quittung und Bestand können nicht getrennt gespeichert werden. Ein Releasewechsel vergibt keinen erneuten Erstbonus.

## Report-Back
