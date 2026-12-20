# Phase 11 – Melden, Moderation und Quoten

## Kontext

[Kontrakt](README.md) · ADR-028 (ModerationCase, Operator), ADR-029 (Sperre wirkt auf Auslieferung) · Masterplan § 5.8 („Moderation ab M2“), M2-Arbeitspaket „Content-Prüfung, Melde-/Sperrprozess, Provenance, Quoten praktisch testen“ · `backend/src/Authoring/Access.php` (`blocked`), `backend/src/Services/ContentService.php` (`asset` prüft `status = 'ready'`), `backend/src/Auth/Scopes.php` (`OPERATOR_USER_IDS` aus Phase 1), `backend/src/Auth/Audit.php` · Frontend: `features/main-hub/` (Weltpanel), `docs/conventions/angular.md`, `css.md`, Design-Tokens.

## Akzeptanzkriterien

- C meldet die Community-Welt von A aus dem Weltpanel (Kategorie und Grund) und B per `report_world`. Der Betreiber sieht beide Meldungen mit `list_reports` und sperrt die Welt mit `decide_report`. Danach liefern Katalog, Content und Medien der Welt für B und C 404, auch mit bekannter Adresse. A sieht die Sperre in `get_world_access`. Entsperren stellt den Zugriff wieder her.
- Ein einzelnes Asset lässt sich sperren; Releases, die es enthalten, liefern es nicht mehr aus.
- Mehr als fünf Meldungen je Account und Tag ergeben `RATE_LIMITED`. Ein Account ohne Betreiberrecht bekommt `moderation:decide` nie angeboten.
- Quoten greifen auf dem Server: Speicher (`QUOTA_ASSET_BYTES`), Aufträge (`QUOTA_JOBS_PER_DAY`, gesamt `QUOTA_JOBS_GLOBAL_PER_DAY`), MCP-Rate (Phase 1). Jede Entscheidung steht in `audit_log`.

## Umsetzung

- [x] Migration `036_moderation.sql`: `reports (report_id CHAR(32) PK, reporter_id, world_id, release_id NULL, category ENUM('rights','inappropriate','broken','spam','other'), reason VARCHAR(1000), status ENUM('open','actioned','dismissed'), created_at, INDEX(status, created_at))`, `moderation_actions (id BIGINT AUTO_INCREMENT PK, operator_id, report_id NULL, action ENUM('block_world','unblock_world','block_asset','unblock_asset','dismiss'), world_id, asset_id NULL, reason VARCHAR(1000), created_at)`.
- [x] `backend/src/Authoring/Moderation.php`: `report(...)` (Zugriff auf die Welt nötig, sonst `not_found`; Rate fünf je Tag), `list(...)`, `decide(...)` (Transaktion: Aktion schreiben, `worlds.blocked` bzw. `world_assets.status = 'blocked'` setzen, Meldung schließen, `audit_log`).
- [x] Werkzeuge: `report_world(world_id, release_id?, category, reason)` (Scope `world:report`). `list_reports(status?, cursor?)` und `decide_report(report_id, action, reason, asset_id?)` (Scope `moderation:decide`, zusätzlich zur Laufzeit `OPERATOR_USER_IDS` prüfen).
- [x] Route `POST /api/reports` (Spieler-Sitzung) mit denselben Regeln.
- [x] Frontend: im Weltpanel Knopf „Melden“ (dezent, nicht neben „Spielen“). Dialog mit Kategorie als Auswahl mit Klartext je Kategorie, Freitext höchstens 1000 Zeichen, Erklärung per ?-Symbol („Der Betreiber prüft die Meldung. Der Creator erfährt nicht, wer gemeldet hat.“), Bestätigung nach dem Senden.
- [x] `get_world_access` zeigt dem Owner `blocked` und den Grund aus der letzten Aktion.
- [x] Quote `QUOTA_JOBS_GLOBAL_PER_DAY` (Vorgabe 300) in der gemeinsamen Warteschlange für `request_asset_generation` und `compile_scene` prüfen. `get_identity` nennt Quoten und Verbrauch.
- [x] Phase 12 bindet das neue Werkzeug `compile_scene` an diese Warteschlange an. Siehe FINDINGS. — in Phase 12 umgesetzt, Auftragstyp `scene_compile`.
- [x] `Scopes::REMOTE` um `world:report` und `moderation:decide` (nur Betreiber) erweitern.
- [x] Deploy backend und frontend. Proben aus den Akzeptanzkriterien. — 20.12.2026, `tools/m2/probes/acceptance.mjs` Punkte 61–63. Quoten für Aufträge und Speicher an der Grenze nicht ausgereizt.
- [x] Doku: `docs/operations/moderation.md` (Ablauf für den Betreiber), `backend/README.md`. Phasenstand in README und `STATE.md`.

## Report-Back

Lokal umgesetzt. Das Panel der Planetenkarte umfasst alle Welten, deshalb zeigt die Auswahl im Dialog Titel und Ersteller an. Die Meldung nennt den Release aus dem Katalog. Entsperren verwendet die Meldung, mit der die aktuelle Sperre ausgesprochen wurde. Der Owner sieht nur den Sperrgrund des Betreibers.

Migration 036 erweitert beide OAuth-Spalten von 200 auf 512 Zeichen. Alle Rechte zusammen belegen 267 Zeichen vor der optionalen Verlängerung. Vor dem gemeinsamen Deploy sichern.

Typecheck, Angular-Lint, PHP-Lint und Build erfolgreich. Bestehende SCSS-Budgetwarnungen. Isoliert mit MySQL 8.4 bis 036 migriert und MCP-Aufrufe lokal geprüft. Fünf Meldungen angenommen, sechste abgewiesen, unbekannter Release abgewiesen, Betreiberrecht zur Laufzeit entzogen, Welt und Medium gesperrt und entsperrt, Meldung verworfen, fünf Audit-Einträge. Eine globale Testgrenze von einem Auftrag erlaubte die Wiederholung mit identischem Schlüssel und lehnte den zweiten Auftrag ab. Browser, Spieler-HTTP und Serverprobe folgen in Phase 14.

**20.12.2026 · Serverprobe.** `OPERATOR_USER_IDS=1` gesetzt, nur Konto A bekommt `moderation:decide`. `tools/m2/probes/acceptance.mjs`: Meldung, Sperre der Welt mit direkter Asset-Adresse, Entsperren mit derselben Meldung (61), Tageslimit für Meldungen (62), Nicht-Betreiber ohne Moderationswerkzeuge (63). `audit_log`: 3 × `block_world`, 3 × `unblock_world`. MCP-Rate griff im Lauf (`RATE_LIMITED`). Nicht geprüft: Meldung über das Weltpanel im Browser, Auftrags- und Speicherquote an der Grenze (Follow-up).
