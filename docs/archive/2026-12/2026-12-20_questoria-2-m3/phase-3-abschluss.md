# Phase 3 · Lauf, Abschluss und Vergabe

**Stand** complete · 21.12.2026 · lokal

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · A/features/episode/{episode,episode-run}.ts, A/services/star.rules.ts, A/features/events/reward/, A/services/{progress,run-store,statistics}.service.ts, A/models/{event-runtime,game-state}.types.ts. completeWhenFinished ruft completeEpisode auf, runId entsteht je Instanz, RunStoreService.save kopiert nur ausgewählte Felder. Sterne und Statistik haben eigene Zwecke.

## Umsetzung

- [x] ADR-035 für den laufbezogenen Ergebnis-Sammler und die Vertrauensgrenze anlegen. StoredRun und SavegameRun um runId, releaseId, stepRevision, typisierte Ergebnisse und offene Vergaben erweitern. startSeedFor, Lauf-ID und Versuchszähler in einem Start speichern. Vor erster Anzeige sichern. Bestehenden Lauf ohne ID genau einmal aufwerten. configure, startAt und Wiederaufnahme behalten ID und Seed. Expliziter Neustart erzeugt beides neu, Pause und Schrittwiederholung behalten beides.
- [x] In A/services/mission-result.ts MissionResult mit episodeId, runId, releaseId, completed, retries, elapsedMs, collected und Ergebnissen je Schritt und Runde erfassen. EpisodeRun.finish akzeptiert bestehendes EventOutcome. Einmal je Schrittversion zählen. Pflichtziele als UND aus completed, correct eines bewertbaren Schritts, collected_at_least und elapsed_ms_at_most. Unbekannte oder fehlende Werte erfüllen kein Ziel. Selbstbestätigung ist kein correct. Ohne Ziele zählt das reguläre Episodenende.
- [x] In A/services/reward.rules.ts complete_mission nur aus aktivem Lauf am Ende zulassen. Erfolg, Sterne, erledigte Mission, Story-Freigaben, Konten, Belege und run=null atomar. Erster Erfolg nur first_clear, spätere nur repeat. Schlüssel je Lauf, Stelle und Runde. Aktive Belege beim Abschluss durch abgeschlossene Mission und Paketnachweis ersetzen. Späte Ereignisse ohne passenden aktiven Lauf ignorieren. Abbruch zahlt nichts. Nicht erfüllte Ziele mit Begründung und neuem Versuch abschließen.
- [x] Legacy-Karten als Anzeige und eindeutige Besitz-ID einbeziehen. Gleiche Karte aus Event und Paket nur einmal. Statistik mit derselben runId separat melden, niemals als Zahlungsquelle. Ergebnisansicht aus bestätigter lokaler Differenz aufbauen. Alte M2-Abschlüsse bleiben erledigt, für Migration Startausstattung in Phase 12 vorsehen. Dynamische Runden reservieren Vergaben bis zum erfolgreichen Abschluss.

## Abnahmekriterien

- [x] Zweifaches finish, Reload am letzten Event, Abbruch, Neustart und echte Wiederholung liefern jeweils den vorgesehenen Saldo. Keine Sterne für bloße Bestätigung. Ein alter Story-Lauf beendet sich weiterhin.
- [x] Mission, Quittung und Bestand können nicht getrennt gespeichert werden. Ein Releasewechsel vergibt keinen erneuten Erstbonus.

## Report-Back

**Prüfumfang.** Manuelle Auswertung in der lokalen Node-Konsole mit Angular-Injektor, `EpisodeRun`, `RunStoreService`, `append` aus `world-actions.ts` und dem Spielstand-Codec. Das Journal lag im Speicher. Ein Reload bestand aus Kodieren, JSON-Rundlauf, Dekodieren und neuer Laufinstanz. Die Regeln wurden direkt übergeben. Die Kataloganbindung folgt in Phase 5, die Abnahme im Browser mit IndexedDB und PHP/MySQL in Phase 16. Kein Push oder Deploy.

**Eingabe.** Profil 7, Welt `welt`, Episode `e` mit zwei Schritten. Pflicht waren Ende, erste Antwort in Schritt 0 richtig, mindestens zwei `x` und höchstens 600000 ms. Schritt 0 meldete zwei `x` und zweimal dasselbe Rundenpaket `d` für einen Schlüssel. Schritt 1 meldete die Karte `k`. Das Erstpaket enthielt 10 Holz und ebenfalls `k`, die Wiederholung 2 Holz. Die Mission öffnete Gebiet `north`.

| Beobachtung | Ergebnis |
|---|---|
| Start, doppeltes und verspätetes Finish | Versuch 1 mit Seed 52620441. Zwei unmittelbare Meldungen und eine spätere derselben Komponente beließen den Index bei 1. Vorzeitiger Abschluss scheiterte an `run.eventIndex`. Keine Auszahlung. |
| Reload vor dem letzten Event und am Ende | Dieselbe Lauf-ID und derselbe Seed. Erst nach dem Abschluss 3 Sterne, 10 Holz, 1 Schlüssel, 1 Karte, Gebiet offen, Mission und eine Quittung vorhanden, Lauf entfernt. Zweiter Abschluss mit demselben Token abgelehnt. |
| Neustart und Abbruch | Versuch 2 mit Seed 52620442 und reserviertem Schlüssel wurde durch Versuch 3 mit neuer ID und Seed 52620443 ersetzt. Nach `run_cleared` weiterhin 10 Holz, 1 Schlüssel und 1 Karte. |
| Wiederholung nach Wechsel von r1 auf r2 | Versuch 4 mit Seed 52620444. `isFirst=false`, 12 Holz, 2 Schlüssel, 1 Karte und weiterhin eine Abschlussquittung. |
| Selbstbestätigung statt bewerteter Antwort | Versuch 5 verfehlte `correct` trotz gesammelter Menge. Ergebnis mit Begründung und ohne Lauf. Salden unverändert. |
| Alter Story-Lauf | Version 2 ohne Weltblock und Lauf-ID, Index 1, Seed 42, zuvor 2 Sterne. Nach Aufwertung und erneutem Laden gleiche ID, Schritt 2 und gleiche Schrittkennung. Ohne Ziele regulär beendet, 0 neue Sterne, Bestwert 2 erhalten, kein Erstbonus. |

**Einheit der Buchung.** [ADR-035](../../../decisions/035-missionsergebnis-und-vergabe.md) beschreibt den Vertrag. `reward.rules.ts` berechnet die gesamte Änderung auf Kopien. `world-actions.ts` übernimmt sie mit dem Abschlusszug in die Journaltransaktion. Erst ihr Erfolg schaltet die Ergebnisansicht frei. `save-reconcile.ts` friert diesen Stand mit dem Paketbeleg ein. Statistik verwendet separat dieselbe Lauf-ID.

**Entscheidungen.** Bei bisherigen Aufgaben zählt die erste richtige Antwort im ersten Versuch für `correct`. Die Zeit eines vor der Rückmeldung verlassenen Schritts wird nicht gespeichert. Statt wie früher eine Pool-Fassung schon bei Anzeige zu meiden, wird sie mit dem Schritt gespeichert, damit ein Neustart der Ansicht die Ziehung behält.

**Prüfungen.** TypeScript ohne Ausgabe und `tools/check.ps1` mit PHP-Syntax, PHP-Stil, Angular-Lint und Produktionsbuild bestanden. Der Einzelbuild meldete Budgetwarnungen für unveränderte Stylesheets.
