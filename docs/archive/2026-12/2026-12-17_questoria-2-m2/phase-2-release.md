# Phase 2 – Veröffentlichen und zurückrollen auf dem Server

## Kontext

[Kontrakt](README.md) · ADR-029, ADR-030 · `backend/src/Authoring/LocalPreview.php` (Export und Aktivierung aus M1), `backend/src/Authoring/DraftValidator.php`, `backend/src/Authoring/Drafts.php`, `backend/src/Services/ContentService.php`, `api-bridge/content-gate.php`, `backend/bin/authoring.php`, `backend/src/Mcp/AuthorTools.php`, `backend/src/Auth/Scopes.php`. M1 Phase 6 und 7 (Report-Back) erklären Paket, Manifest und Lesestellen.

Chesterton: `LocalPreview` ist nur auf dem lokalen Rechner und nur über die Kommandozeile aktivierbar, weil M1 keinen Veröffentlichungsweg mit Rechten hatte. Export und Aktivierung selbst sind richtig und werden wiederverwendet, nicht neu geschrieben. `ContentService::preview()` hält den Katalog auf dem Server leer; das fällt hier weg.

## Akzeptanzkriterien

- Auf questoria.info baut ein Agent mit A per MCP eine Welt, ruft `submit_for_review` und mit `release:publish` `publish_release` auf. A sieht die Welt danach in der Galaxie und spielt eine Mission durch.
- Ein Token ohne `release:publish` bekommt bei `publish_release` `NOT_AUTHORIZED`, der Live-Stand bleibt unverändert. Eine Änderung am Entwurf nach `submit_for_review` macht den Review ungültig (`REVISION_CONFLICT`).
- `rollback_release` setzt den Zeiger auf einen früheren Release derselben Welt, ein erneuter Aufruf mit dem neueren Release stellt ihn wieder her. Eine laufende Mission endet auf ihrem Release, erst die Rückkehr zur Karte lädt den neuen.
- Schlägt die Aktivierung mittendrin fehl (Probe: Zielordner existiert schon), bleibt der aktive Release unverändert und es bleibt kein halber Release-Ordner zurück.
- Lokal funktionieren `bin/authoring.php export` und `preview-import` weiter.

## Umsetzung

- [x] Refactor-Commit zuerst (Tidy First): Kern aus `LocalPreview::export/activate` nach `backend/src/Authoring/Releases.php` ziehen: `package(string $draft, int $revision, string $hash): array` und `activate(string $package, ?string $expectedActive, bool $reset = false): array`. Ablage unter `storage/packages/` und `storage/releases/`. `LocalPreview` behält die Sperre `Scopes::local()` und den CLI-Zwang und ruft `Releases` auf. Alle Lesestellen von `storage/preview/releases` (Grep nach `preview/releases` in `backend/` und `api-bridge/`) auf `storage/releases` umstellen. Verhalten lokal unverändert, dann committen.
- [x] Migration `028_release_reviews.sql`: `release_reviews (review_id CHAR(32) PK, world_id, draft_id, revision INT UNSIGNED, validation_hash CHAR(64), package_id CHAR(32), summary TEXT, status ENUM('pending','published','invalid') , created_by INT UNSIGNED, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, published_release_id NULL)`, Fremdschlüssel auf `drafts(draft_id, created_by)`. Zeichensätze wie in `018_drafts.sql`.
- [x] `AuthorTools`: `submit_for_review(draft_id, revision, validation_hash, summary)` (Scope `release:submit`): Vollprüfung, `Releases::package`, Review anlegen, Antwort `review_id`, `manifest` ohne interne Felder. `publish_release(review_id, approved_revision, idempotency_key)` (Scope `release:publish`): Besitz der Welt, Review `pending`, Revision des Entwurfs gleich `approved_revision`, Entwurfsbasis gleich aktivem Release, dann `Releases::activate`, Review `published`, Entwurf `closed`, `audit_log` `release.publish`. Wiederholung mit gleichem Schlüssel liefert dieselbe Antwort (Muster `draft_requests`). `list_releases(world_id, cursor?)` (Scope `content:read`, nur Owner): Release-ID, Vorgänger, Zeit, aktiv ja/nein. `rollback_release(world_id, release_id, reason, idempotency_key)` (Scope `release:rollback`, nur Owner): Zeiger setzen, `audit_log` `release.rollback` mit Grund.
- [x] Jede Entwurfsänderung (`Drafts`/`DraftBatch`) setzt offene Reviews dieses Entwurfs auf `invalid`.
- [x] `Scopes::REMOTE` um `release:submit`, `release:publish`, `release:rollback` erweitern.
- [x] `ContentService`: `preview()`-Gate entfernen. Der Katalog liest immer aktive Releases eigener und gewährter Welten (bestehende Abfrage, ohne `PLAYER_PREVIEW`-Bedingung). Lokal bleibt der Vorschau-Build (`content-endpoints.preview.ts`) nutzbar; `PLAYER_PREVIEW` entfällt nur als Sperre.
- [x] `backend/bin/authoring.php`: Hilfe um die neuen Werkzeuge ergänzen, falls dort Werkzeuge gelistet sind.
- [x] Deploy backend. Probe gegen questoria.info mit Skripten unter `tools/m2/probes/` (JS-MCP-SDK): Welt mit einer Mission bauen, Review, Veröffentlichen ohne und mit Recht, Änderung nach Review, Rollback hin und zurück, Aktivierung mit vorhandenem Zielordner. Spiel im Browser mit Screenshots: Galaxie zeigt die Welt, Mission bis Abschluss, Neuladen setzt fort. — 20.12.2026 per Skript belegt. Spiel im Browser mit Screenshots und lokale CLI `export`/`preview-import` offen: Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [x] Doku: `data/_authoring/README.md` (Veröffentlichen), `backend/README.md`, `AGENTS.md` Content-Repository-Absatz. Phasenstand in README und `STATE.md`.

## Report-Back

**Umsetzung lokal abgeschlossen am 17.12.2026.** Der gemeinsame Release-Kern wurde zuerst separat committet (`af5f9a1`). Die lokale CLI enthält keine MCP-Werkzeugliste. Bestehende lokale Vorschauordner bleiben lesbar. Migration 028 ergänzt auch die Wiederholungsantworten je Konto und Welt sowie den Rückrollgrund im Audit. Vor dem gemeinsamen Deploy nach Phase 2a sichern.

Typecheck, Angular-Lint, PHP-Lint und Produktionsbuild erfolgreich. Der Build meldet CSS-Budgetwarnungen. Kein Deploy und keine Serverprobe. Die offene Zeile und die Laufzeitbelege einschließlich CLI und Fehlerfall mit vorhandenem Zielverzeichnis gehören zur Schlussprobe in Phase 2b.

**17.12.2026 · Serverprobe in Phase 2b nicht möglich, verschoben nach Phase 14.** Deploy mit Migration 028 ist auf questoria.info angekommen: Discovery bietet `release:submit`, `release:publish` und `release:rollback` an, `tools/list` zeigt die vier neuen Werkzeuge, lesende mit `readOnlyHint: true`. Einreichen scheitert vorher an der Prüfung: Jedes Bild-Pflichtfeld braucht ein Medium der Welt (`invalid_asset`), und auf dem Server entstehen Medien erst mit Phase 4. Die Annahme dieses Plans, die Probe ergänze Medien „auf dem Weg aus Phase 2“, trägt nicht; es gab nie einen. Datenbankstand 17.12.2026: keine Zeile in `release_reviews` und `world_releases`. Alle Laufzeitbelege dieser Phase einschließlich lokaler CLI laufen in Phase 14 ([Report-Back 2b](phase-2b-m1-server.md#report-back)).

**20.12.2026 · Serverprobe in Phase 14.** `tools/m2/probes/acceptance.mjs` baut Welten mit Medien und veröffentlicht sie über `validate_draft` → `submit_for_review` → `publish_release`. Belegt: Veröffentlichen ohne Recht und fremde Einreichung abgewiesen (Punkte 25, 26), fehlerhafte Aktivierung mit falscher Revision ändert den Live-Stand nicht (28), Rollback auf R1 und Reaktivierung von R2 (39), laufendes Level endet auf seinem Release (38). `audit_log`: 12 × `release.publish`, 7 × `release.rollback`. Nach dem Lauf `deploy.cmd backup` (2026-12-20_1336, 385 Dateien) und `restore-probe.ps1` auf einer Wegwerf-MySQL: OK, 74 Dateien gegen Manifeste geprüft. Offen: Spiel im Browser mit Screenshots, CLI `export`/`preview-import` (Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“)).
