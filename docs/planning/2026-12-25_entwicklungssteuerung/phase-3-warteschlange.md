# Phase 3 · Warteschlange für Entwicklungsaufträge

## Kontext

[Kontrakt](README.md#kontrakt) · [ADR-055](../../decisions/055-eine-auftragswarteschlange.md). B/Authoring/Jobs.php, B/Mcp/{AuthorTools,Registry,Tool,Schema}.php, B/Migrations/sql/{030_jobs,037_scene_builds}.sql, `tools/worker/worker.mjs`.

Fehlerklassen: MySQL sortiert die Schlüssel einer `JSON`-Spalte um. Ein- und Ausgaben bleiben `LONGTEXT` mit `JSON_VALID`, wie heute. Migrationen müssen wiederholbar sein.

Heute verstehen: `Jobs` sieht immer nur Aufträge des eigenen Kontos, bindet die Übernahme an die Verbindung (`claimed_family`), unterscheidet in `finish` Erfolg und Fehler daran, ob `asset_ids` gesetzt ist, und zählt jede Zeile ins Tageskontingent. Alle vier Punkte gelten weiter für Medienaufträge und nicht für Entwicklungsaufträge.

## Umsetzung

- [ ] Migration: `jobs.world_id`, `draft_id`, `draft_revision` auf NULL erlaubt; `type` um `plan`, `implement`, `content`, `asset`; `status` um `draft`, `review`, `blocked`; neue Spalten `proposal_id CHAR(32) NULL`, `priority TINYINT UNSIGNED NOT NULL DEFAULT 3` (1 = zuerst), `claimed_by INT UNSIGNED NULL`; Index über `(type, status, priority, created_at)`. Neue Tabellen `job_dependencies (job_id, depends_on)` mit Fremdschlüsseln auf `jobs` und `ON DELETE CASCADE`, `job_events (event_id, job_id, user_id, kind, note, created_at)`.
- [ ] Neue Klasse `B/Development/Board.php` für Entwicklungsaufträge: Übernahme, Lebenszeichen, Ergebnis, Fehler, Abnahme, Liste, Einzelansicht. Jeder Zustandswechsel folgt der Tabelle im Kontrakt, läuft in einer Transaktion mit Zeilensperre und schreibt einen Eintrag in `job_events`. Alles andere wird mit `invalid_transition` abgelehnt.
- [ ] `claim_job`: enthält `types` Entwicklungsarten, braucht es `development:work` und geht an `Board`; gemischte Listen mit `invalid_types` ablehnen. Gewählt wird nach Priorität und Alter unter allen Konten, nur `pending`, nur mit erfüllten Vorgängern und nicht aus abgelehnten Vorschlägen. `claimed_by` = eigenes Konto, Leihe 2 Stunden.
- [ ] Abgelaufene Leihen: die vorhandene Aufräumabfrage erfasst zusätzlich alle Entwicklungsaufträge, unabhängig vom Konto des Anlegers.
- [ ] `complete_job`: `asset_ids` wird optional im Schema und bleibt für Medienaufträge Pflicht. Bei Entwicklungsaufträgen ist `result` mit `summary` Pflicht, dazu freiwillig `evidence`, `commit`, `refs`; Zustand danach `review`. Die Unterscheidung Erfolg oder Fehler hängt am Werkzeugnamen, nicht an `asset_ids`.
- [ ] `fail_job` für Entwicklungsaufträge: zurück auf `pending`, wenn `retryable` und unter drei Versuchen, sonst `failed`.
- [ ] Neu `heartbeat_job(job_id, note?)`: verlängert die Leihe des eigenen Auftrags und hält `note` als Ereignis fest.
- [ ] Neu `review_job(job_id, action, note?, idempotency_key)` mit `approve`, `return`, `cancel`, `release`, `block`, `unblock`, `reopen`; `return` und `block` verlangen `note`.
- [ ] `list_jobs` bekommt `area` (`assets` Vorgabe, `development`) und `proposal_id`; `get_job_status` liefert bei Entwicklungsaufträgen Eingabe, Ergebnis, Vorgänger und Ereignisse. Betreiber sehen alle, Autoren die aus eigenen Vorschlägen. Blättern wie in `Jobs::page` mit signiertem Cursor.
- [ ] `Jobs::usage` zählt nur Medienarten.

## Abnahmekriterien

- [ ] Die Migration läuft lokal zweimal ohne Fehler; vorhandene Aufträge bleiben unverändert lesbar.
- [ ] Lokal belegt: zwei Übernahmen desselben Auftrags, nur eine gewinnt; ein Auftrag mit offenem Vorgänger wird übersprungen; jeder nicht erlaubte Wechsel wird abgelehnt.
- [ ] Die Aufrufe des Workers (`claim_job`, `complete_job`, `fail_job`) sind unverändert gültig.
- [ ] `composer lint` ist grün.

## Report-Back
