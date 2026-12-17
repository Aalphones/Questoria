# Phase 4 – Medien hochladen, importieren und prüfen

**Stand:** complete – lokal umgesetzt. Messung und Serverabnahme folgen in Phase 14.

## Kontext

[Kontrakt](README.md) · Masterplan § 5.5 (Asset-Ingestion, Pflichtfelder je Asset, SVG-Regeln) · `backend/src/Authoring/Assets.php`, `backend/src/Mcp/ImageProbe.php`, `backend/src/Auth/McpAuth.php` (`issue`, `consumeUpload`), `backend/src/OAuth/AuthorEndpoint.php` (Route `PUT /probe/{key}`), `backend/src/Mcp/Registry.php` (Probe-Werkzeuge), `backend/bin/local-media.php` (lokale Registrierung aus M1), `backend/src/Migrations/sql/021_world_assets.sql`, `data/_authoring/ASSET_REQUIREMENTS.md`, `frontend/public/.htaccess`. M0 Phase 6 Report-Back (Transferprobe, Grenzen 256 KiB inline und 5 MiB per PUT).

Chesterton: `probe_image_transfer`, `probe_upload_url`, `ImageProbe`, Scope `probe:upload` und `MCP_PROBE_USER_IDS` waren die Übertragungsprobe aus M0. Sie speichern nichts für Welten und werden durch den echten Upload ersetzt und entfernt.

## Akzeptanzkriterien

- Ein Agent lädt ein PNG inline (`content_base64`, bis 256 KiB) und ein größeres WebP per PUT hoch, beide werden zu `ready`-Assets der Welt mit SHA-256, Größe, Maßen, Herkunft und Lizenz. Ein MP3 und ein GLB ebenso.
- Abgelehnt mit Prüfbefund und ohne Spuren außerhalb der Quarantäne: falsche Dateiart unter richtiger Endung, Bild über 4096 px, SVG mit `<script>`, Eventhandler, externem `href` oder `foreignObject`, GLB mit externer `uri`, Datei über der Grenze, abgebrochener Upload, zweiter PUT auf dieselbe Adresse, Upload nach Ablauf.
- `import_asset` holt eine Datei von einem erlaubten Host. Abgelehnt werden fremde Hosts, `http:`, Weiterleitung auf einen anderen Host, Adressen, die auf private oder reservierte IP-Bereiche auflösen (z. B. `127.0.0.1`, `10.x`, `169.254.169.254`).
- Über `QUOTA_ASSET_BYTES` ergibt `ASSET_LIMIT_EXCEEDED`. Gleiche Bytes bei einem anderen Account verraten nichts über dessen Assets.
- `get_capabilities` nennt die gemessenen Grenzen von Strato.

## Umsetzung

- [ ] Phase 14 – Strato messen: `diag.php` liest `upload_max_filesize`, `post_max_size`, `memory_limit`, `max_execution_time` und GD-Fähigkeiten (`gd_info()`, WebP-Unterstützung). PUT mit 5, 10 und 20 MiB auf die echte Upload-Route mit jeweils neuer Adresse. Ergebnis im Report-Back; die kleinere der gemessenen Grenze und 20 MiB gilt als `max_bytes` für GLB, 10 MiB für Audio, 8 MiB für Bilder.
- [x] Migration `029_asset_uploads.sql`: `asset_uploads (upload_id CHAR(32) PK, user_id, world_id, draft_id, role VARCHAR(40), mime VARCHAR(100), bytes INT UNSIGNED, sha256 BINARY(32) NULL, status ENUM('prepared','received','finalized','rejected'), expires_at, created_at)`. `world_assets` um `mime VARCHAR(100) NOT NULL DEFAULT ''`, `bytes INT UNSIGNED NOT NULL DEFAULT 0`, `created_at` ergänzen.
- [x] `backend/src/Authoring/AssetValidator.php`: `check(string $bytes, string $declaredMime, string $role): array` liefert `mime`, `metadata` (Maße bzw. Modellstatistik) oder wirft `DraftError` mit Code und Pfad. Bilder: `finfo` und `getimagesizefromstring`, nur PNG/JPEG/WebP, höchstens 4096 × 4096, Neukodierung mit GD nach WebP (entfernt Metadaten; ohne WebP in GD nach PNG). Audio: MP3 (Frame-Sync bzw. ID3), OGG (`OggS`), WAV (`RIFF…WAVE`). SVG: `DOMDocument::loadXML` mit `LIBXML_NONET`, Elemente nur `svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop title desc`, Attribute ohne `on*`, `href`/`xlink:href` nur `#…`, kein `url(` außer `url(#…)`, neu serialisieren. GLB: Magic `glTF`, Version 2, JSON-Chunk parsen, keine `uri` in `buffers` und `images`, Zähler für Meshes, Materialien, Texturen, Knoten, Skins, Animationen und Dreiecke aus den Index-Accessoren.
- [x] Werkzeuge in `AuthorTools` (Scope `assets:write`, Entwurf muss eigener offener Entwurf sein): `prepare_asset_upload(draft_id, role, mime, bytes, sha256?)` → `upload_id`, `url` (`MCP_ISSUER/upload/<key>`, 600 s, einmalig), `max_bytes`, `inline_limit`. `finalize_asset_upload(draft_id, upload_id, metadata, idempotency_key, content_base64?)`: `metadata` = `asset_id` (Muster wie M1-Asset-IDs), `roles[]`, `tags[]`, `origin`, `license`, optional `style_id`, `prompt_ref`. Bytes aus Quarantäne bzw. Base64, Hash vergleichen, prüfen, nach `storage/drafts/<asset_id>` verschieben, `world_assets` `ready`, Quarantäne löschen. `import_asset(draft_id, source_url, role, metadata, idempotency_key)`: nur wenn `ASSET_IMPORT_HOSTS` gesetzt (sonst nicht in `tools/list`), synchron, `https`, Host in der Liste, DNS auflösen und jede Adresse mit `filter_var(..., FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)` prüfen, Abruf per cURL mit `CURLOPT_RESOLVE` auf die geprüfte IP, keine automatischen Weiterleitungen (höchstens drei, jede erneut geprüft), 20 s, Größengrenze beim Lesen. Danach derselbe Prüfweg; Antwort `asset_id` (synchron statt Job-ID, im Report-Back als Abweichung zum Masterplan festhalten).
- [x] Route `PUT /upload/{key}` in `AuthorEndpoint` (ersetzt `/probe/{key}`), schreibt nach `storage/quarantine/<upload_id>`, liest höchstens `max_bytes + 1`. `.htaccess`-Regel aus Phase 1 um `upload/` erweitern. Upload-Token-Art `upload` mit Scope `assets:write` statt `probe:upload`.
- [x] Quote: Summe `bytes` aller Assets des Accounts plus angemeldeter Upload gegen `QUOTA_ASSET_BYTES` vor `prepare` und vor `finalize`. Hash-Abgleich nur innerhalb des eigenen Accounts.
- [x] Aufräumen: Quarantäne-Dateien und `asset_uploads` älter als einen Tag bei jedem `prepare` löschen (höchstens 50 je Aufruf).
- [x] Probe-Werkzeuge, `ImageProbe`, `probe:upload`, `MCP_PROBE_USER_IDS` und `storage/probe/` entfernen (eigener Commit, Grep nach `probe` in `backend/` als Inventar vorher).
- [x] `get_capabilities` Kategorie `limits`: Dateiarten, Grenzen je Rolle, Inline-Grenze, Quote und Restkontingent.
- [ ] Deploy backend und frontend (`.htaccess`). Proben aus den Akzeptanzkriterien mit `tools/m2/probes/`.
- [x] Doku: `data/_authoring/ASSET_REQUIREMENTS.md` (Upload-Weg, Grenzen, SVG-Regeln), `JSON_SCHEMA_REFERENCE.md` falls Asset-Felder sich ändern. Phasenstand in README und `STATE.md`.

## Report-Back

Die M0-Bildprobe ist separat entfernt (20de419). Migration 029 verbindet die Einmaladresse über ihren Hash mit Entwurf und Konto. Die Quote berücksichtigt auch offene Reservierungen. Die Eingabe-Endung bleibt Teil der ID, nach der Neukodierung liefert der Server den gespeicherten MIME-Typ. Der synchrone Import gibt abweichend vom Masterplan direkt eine Asset-ID zurück. Ohne freigegebene Hosts fehlt das Werkzeug im Katalog.

Lokal geprüft mit PHP-Syntaxprüfung, PHP-CS-Fixer, JSON-Parser, TypeScript, Angular-Lint und Produktionsbuild. Der Build meldet CSS-Budgetwarnungen. Keine Migration ausgeführt, kein Deploy und keine Serverprobe. Die Vorgaben sind 256 KiB inline, 8 MiB je Bild, 10 MiB je Audiodatei, 20 MiB je GLB und 500 MiB je Konto. Vor dem gemeinsamen Deploy sichern. In Phase 14 auch GD-Unterstützung und tatsächliche Grenzen prüfen.
