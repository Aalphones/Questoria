# Phase 3 · Warteschlange für Entwicklungsaufträge

## Kontext

[Kontrakt](README.md#kontrakt) · [ADR-055](../../../decisions/055-eine-auftragswarteschlange.md). B/Authoring/Jobs.php, B/Mcp/{AuthorTools,Registry,Tool,Schema}.php, B/Migrations/sql/{030_jobs,037_scene_builds}.sql, `tools/worker/worker.mjs`.

Fehlerklassen: MySQL sortiert die Schlüssel einer `JSON`-Spalte um. Ein- und Ausgaben bleiben `LONGTEXT` mit `JSON_VALID`, wie heute. Migrationen müssen wiederholbar sein.

Heute verstehen: `Jobs` sieht immer nur Aufträge des eigenen Kontos, bindet die Übernahme an die Verbindung (`claimed_family`), unterscheidet in `finish` Erfolg und Fehler daran, ob `asset_ids` gesetzt ist, und zählt jede Zeile ins Tageskontingent. Alle vier Punkte gelten weiter für Medienaufträge und nicht für Entwicklungsaufträge.

## Umsetzung

- [x] Migration: `jobs.world_id`, `draft_id`, `draft_revision` auf NULL erlaubt; `type` um `plan`, `implement`, `content`, `asset`; `status` um `draft`, `review`, `blocked`; neue Spalten `proposal_id CHAR(32) NULL`, `priority TINYINT UNSIGNED NOT NULL DEFAULT 3` (1 = zuerst), `claimed_by INT UNSIGNED NULL`; Index über `(type, status, priority, created_at)`. Neue Tabellen `job_dependencies (job_id, depends_on)` mit Fremdschlüsseln auf `jobs` und `ON DELETE CASCADE`, `job_events (event_id, job_id, user_id, kind, note, created_at)`.
- [x] Neue Klasse `B/Development/Board.php` für Entwicklungsaufträge: Übernahme, Lebenszeichen, Ergebnis, Fehler, Abnahme, Liste, Einzelansicht. Jeder Zustandswechsel folgt der Tabelle im Kontrakt, läuft in einer Transaktion mit Zeilensperre und schreibt einen Eintrag in `job_events`. Alles andere wird mit `invalid_transition` abgelehnt.
- [x] `claim_job`: enthält `types` Entwicklungsarten, braucht es `development:work` und geht an `Board`; gemischte Listen mit `invalid_types` ablehnen. Gewählt wird nach Priorität und Alter unter allen Konten, nur `pending`, nur mit erfüllten Vorgängern und nicht aus abgelehnten Vorschlägen. `claimed_by` = eigenes Konto, Leihe 2 Stunden.
- [x] Abgelaufene Leihen: die vorhandene Aufräumabfrage erfasst zusätzlich alle Entwicklungsaufträge, unabhängig vom Konto des Anlegers.
- [x] `complete_job`: `asset_ids` wird optional im Schema und bleibt für Medienaufträge Pflicht. Bei Entwicklungsaufträgen ist `result` mit `summary` Pflicht, dazu freiwillig `evidence`, `commit`, `refs`; Zustand danach `review`. Die Unterscheidung Erfolg oder Fehler hängt am Werkzeugnamen, nicht an `asset_ids`.
- [x] `fail_job` für Entwicklungsaufträge: zurück auf `pending`, wenn `retryable` und unter drei Versuchen, sonst `failed`.
- [x] Neu `heartbeat_job(job_id, note?)`: verlängert die Leihe des eigenen Auftrags und hält `note` als Ereignis fest.
- [x] Neu `review_job(job_id, action, note?, idempotency_key)` mit `approve`, `return`, `cancel`, `release`, `block`, `unblock`, `reopen`; `return` und `block` verlangen `note`.
- [x] `list_jobs` bekommt `area` (`assets` Vorgabe, `development`) und `proposal_id`; `get_job_status` liefert bei Entwicklungsaufträgen Eingabe, Ergebnis, Vorgänger und Ereignisse. Betreiber sehen alle, Autoren die aus eigenen Vorschlägen. Blättern wie in `Jobs::page` mit signiertem Cursor.
- [x] `Jobs::usage` zählt nur Medienarten.

## Abnahmekriterien

- [x] Die Migration läuft lokal zweimal ohne Fehler; vorhandene Aufträge bleiben unverändert lesbar.
- [x] Lokal belegt: zwei Übernahmen desselben Auftrags, nur eine gewinnt; ein Auftrag mit offenem Vorgänger wird übersprungen; jeder nicht erlaubte Wechsel wird abgelehnt.
- [x] Die Aufrufe des Workers (`claim_job`, `complete_job`, `fail_job`) sind unverändert gültig.
- [x] `composer lint` ist grün.

## Report-Back

Umgesetzt am 26.12.2026, nicht ausgeliefert.

**Belegt:** Migration 045 lief auf MySQL zweimal ohne Fehler, auf einem Bestand mit 63 Medienaufträgen, der danach unverändert war, und ergänzt nach einem Abbruch die fehlenden Tabellen. 56 Proben über HTTP liefen gegen das echte Backend mit Wegwerf-Datenbank: Bei zwölf Paaren gleichzeitiger Übernahmen über zwei Serverprozesse gewinnt je genau eine, ein Auftrag mit offenem Vorgänger wird übersprungen, von 80 Kombinationen aus Zustand und Vorgang gelingen genau die 17 erlaubten und 63 werden abgelehnt. Dieselben 18 Medienproben mit den Aufrufen des Workers liefen gegen den alten und den neuen Stand mit gleichen Antworten; nur der Hinweistext bei fehlenden `asset_ids` ist ein anderer. `composer lint` und `tools/check.ps1` sind grün. **Nicht belegt:** MariaDB auf questoria.info und das Worker-Programm selbst; das gehört zu Phase 8.

**Abweichungen vom Plan:**

- Die Tabelle `development_proposals` aus Phase 4 legt schon Migration 045 an. Ohne sie lässt sich nicht prüfen, ob ein Auftrag aus einem abgelehnten Vorschlag stammt.
- Abgelaufene Leihen von Entwicklungsaufträgen beendet `Board` bei jedem eigenen Aufruf statt der vorhandenen Aufräumabfrage. Die Wirkung ist gleich, der Worker wartet so aber nie auf fremde Aufträge.
- `release` gilt für zwei Fälle, weil der Kontrakt nur einen Namen dafür hat: Entwurf freigeben und übernommenen Auftrag zurücklegen. Jede Entscheidung des Betreibers zurück auf `pending` setzt die Versuche auf null.
- Die Übernahme gehört dem Konto, nicht der Verbindung. Ein zweiter Chat desselben Kontos darf einen begonnenen Auftrag abliefern.
- `claim_job`, `complete_job`, `fail_job`, `get_job_status` und `list_jobs` erscheinen, sobald eines ihrer zwei Rechte erteilt ist. Welches der Aufruf braucht, entscheidet sich an der Auftragsart.
- `list_jobs` mit `area` `development` lehnt `world_id` ab, statt stillschweigend nichts zu finden.
