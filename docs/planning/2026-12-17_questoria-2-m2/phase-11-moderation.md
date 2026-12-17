# Phase 11 – Melden, Moderation und Quoten

## Kontext

[Kontrakt](README.md) · ADR-028 (ModerationCase, Operator), ADR-029 (Sperre wirkt auf Auslieferung) · Masterplan § 5.8 („Moderation ab M2“), M2-Arbeitspaket „Content-Prüfung, Melde-/Sperrprozess, Provenance, Quoten praktisch testen“ · `backend/src/Authoring/Access.php` (`blocked`), `backend/src/Services/ContentService.php` (`asset` prüft `status = 'ready'`), `backend/src/Auth/Scopes.php` (`OPERATOR_USER_IDS` aus Phase 1), `backend/src/Auth/Audit.php` · Frontend: `features/main-hub/` (Weltpanel), `docs/conventions/angular.md`, `css.md`, Design-Tokens.

## Akzeptanzkriterien

- C meldet die Community-Welt von A aus dem Weltpanel (Kategorie und Grund) und B per `report_world`. Der Betreiber sieht beide Meldungen mit `list_reports` und sperrt die Welt mit `decide_report`. Danach liefern Katalog, Content und Medien der Welt für B und C 404, auch mit bekannter Adresse. A sieht die Sperre in `get_world_access`. Entsperren stellt den Zugriff wieder her.
- Ein einzelnes Asset lässt sich sperren; Releases, die es enthalten, liefern es nicht mehr aus.
- Mehr als fünf Meldungen je Account und Tag ergeben `RATE_LIMITED`. Ein Account ohne Betreiberrecht bekommt `moderation:decide` nie angeboten.
- Quoten greifen auf dem Server: Speicher (`QUOTA_ASSET_BYTES`), Aufträge (`QUOTA_JOBS_PER_DAY`, gesamt `QUOTA_JOBS_GLOBAL_PER_DAY`), MCP-Rate (Phase 1). Jede Entscheidung steht in `audit_log`.

## Umsetzung

- [ ] Migration `036_moderation.sql`: `reports (report_id CHAR(32) PK, reporter_id, world_id, release_id NULL, category ENUM('rights','inappropriate','broken','spam','other'), reason VARCHAR(1000), status ENUM('open','actioned','dismissed'), created_at, INDEX(status, created_at))`, `moderation_actions (id BIGINT AUTO_INCREMENT PK, operator_id, report_id NULL, action ENUM('block_world','unblock_world','block_asset','unblock_asset','dismiss'), world_id, asset_id NULL, reason VARCHAR(1000), created_at)`.
- [ ] `backend/src/Authoring/Moderation.php`: `report(...)` (Zugriff auf die Welt nötig, sonst `not_found`; Rate fünf je Tag), `list(...)`, `decide(...)` (Transaktion: Aktion schreiben, `worlds.blocked` bzw. `world_assets.status = 'blocked'` setzen, Meldung schließen, `audit_log`).
- [ ] Werkzeuge: `report_world(world_id, release_id?, category, reason)` (Scope `world:report`). `list_reports(status?, cursor?)` und `decide_report(report_id, action, reason, asset_id?)` (Scope `moderation:decide`, zusätzlich zur Laufzeit `OPERATOR_USER_IDS` prüfen).
- [ ] Route `POST /api/reports` (Spieler-Sitzung) mit denselben Regeln.
- [ ] Frontend: im Weltpanel Knopf „Melden“ (dezent, nicht neben „Spielen“). Dialog mit Kategorie als Auswahl mit Klartext je Kategorie, Freitext höchstens 1000 Zeichen, Erklärung per ?-Symbol („Der Betreiber prüft die Meldung. Der Creator erfährt nicht, wer gemeldet hat.“), Bestätigung nach dem Senden.
- [ ] `get_world_access` zeigt dem Owner `blocked` und den Grund aus der letzten Aktion.
- [ ] Quote `QUOTA_JOBS_GLOBAL_PER_DAY` (Vorgabe 300) in `request_asset_generation` und `compile_scene` prüfen. `get_identity` nennt Quoten und Verbrauch.
- [ ] `Scopes::REMOTE` um `world:report` und `moderation:decide` (nur Betreiber) erweitern.
- [ ] Deploy backend und frontend. Proben aus den Akzeptanzkriterien.
- [ ] Doku: `docs/operations/moderation.md` (Ablauf für den Betreiber), `backend/README.md`. Phasenstand in README und `STATE.md`.

## Report-Back
