# Phase 7 – Entwurfsvorschau

## Kontext

[Kontrakt](README.md) · ADR-029 („Entwürfe werden nie über die Spieler-Auslieferung ausgeliefert. Vorschauen laufen über einen eigenen, kurzlebigen Weg“) · Masterplan § 5.2 (`preview_draft`, `get_preview_report`), M2-Arbeitspaket „Draft Preview isolieren“ · `backend/src/Authoring/Releases.php` (`package`), `backend/src/Services/ContentService.php`, `backend/src/Controllers/ContentController.php`, `api-bridge/content-gate.php`, `backend/public/index.php` · Frontend: `app.routes.ts`, `services/content.service.ts`, `services/content-endpoints.ts`, `services/savegame.service.ts`, `services/progress.service.ts`, `features/episode/`, `features/map/`.

Der lokale Vorschau-Build aus M1 (`content-endpoints.preview.ts`, Konfiguration `preview` in `angular.json`) ist ein Entwicklungswerkzeug und bleibt unberührt. Diese Phase baut die Vorschau für Entwürfe auf dem Server; sie heißt im Code `draft-preview`, um Verwechslungen zu vermeiden.

## Akzeptanzkriterien

- `preview_draft` liefert für einen eigenen Entwurf einen Link `https://questoria.info/draft-preview/<token>`, gültig 60 Minuten. A öffnet ihn angemeldet und spielt die Mission des Entwurfs. Ein Banner zeigt „Vorschau – nichts wird gespeichert“.
- Kein Spielstand, keine Erfolge, keine Statistik werden geschrieben (Netzwerkprotokoll ohne `PUT`/`POST` auf diese Routen).
- B öffnet denselben Link und bekommt 404. Ohne Sitzung 401. Nach Ablauf 404. Die Medien der Vorschau sind nur über den Vorschauweg abrufbar, nicht über `/content/worlds/…`.
- Fehler im Vorschau-Client (fehlendes Medium, Ladefehler eines Events) landen per `get_preview_report` beim Agenten.

## Umsetzung

- [x] Migration `032_preview_links.sql`: `preview_links (token_hash CHAR(64) PK, user_id, world_id, draft_id, revision INT UNSIGNED, package_id CHAR(32), expires_at, created_at)`, `preview_reports (id BIGINT AUTO_INCREMENT PK, token_hash, kind VARCHAR(40), detail VARCHAR(500), created_at)`, höchstens 200 Berichte je Token.
- [x] Werkzeuge: `preview_draft(draft_id, revision, mission_id?)` (Scope `preview:read`, eigener Entwurf; Vollprüfung ohne Blocker, `Releases::package`, Token 32 Byte zufällig, nur Hash gespeichert) → `preview_id` (= erste 16 Zeichen des Hashes), `url`, `expires_in`. `get_preview_report(preview_id)` (Scope `preview:read`, nur eigene) → Validierungsbericht und gesammelte Client-Fehler.
- [x] Backend-Routen unter `/api/draft-preview/{token}/…` spiegeln die Content-Routen (`themes/{themeId}`, `manifest`, `episodes/{id}`, `events/{id}`) und `GET /api/draft-preview/{token}/media/{asset_id}`. Sie lesen das Paket unter `storage/packages/<package_id>` statt eines Releases. Prüfung: Sitzung des Accounts, der den Link erzeugt hat (in Phase 10 zusätzlich der Owner bei eingereichten Beiträgen), Token nicht abgelaufen. `Cache-Control: private, no-store`. `POST /api/draft-preview/{token}/report` nimmt `{kind, detail}` an.
- [x] `ContentService` bekommt eine Quelle-Abstraktion (Release oder Paket), damit die Auflösung von Welt, Mission, Event und Medien nicht doppelt existiert.
- [x] Frontend: Route `draft-preview/:token` (mit Login-Wächter) setzt einen Vorschau-Modus in `ContentService` (Endpunkte mit Token) und schaltet `SavegameService`, `ProgressService`-Schreiben, Erfolge und Statistik auf Nur-Speicher. Banner oben, nicht schließbar. Ladefehler und fehlende Medien schickt ein `ErrorHandler`-Zusatz im Vorschau-Modus an die Report-Route (gedrosselt, höchstens ein Bericht je Fehlerart und Minute). Einstieg: Karte der Welt bzw. direkt die Mission bei `mission_id`.
- [x] Deploy backend und frontend. Proben aus den Akzeptanzkriterien, Spiel der Vorschau im Browser mit Netzwerkprotokoll. — 20.12.2026 per Skript. Spiel der Vorschau im Browser offen: Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [x] Doku: `data/_authoring/README.md` (Vorschau vor Veröffentlichen), `docs/code-map.md`. Phasenstand in README und `STATE.md`.

## Report-Back

Lokal umgesetzt, Typecheck/Build, ESLint und PHP-CS-Fixer grün; kein Deploy, keine Serverprobe (Phase 14, Betrieb → Proben gesammelt). Migration 032 ist neu: vor dem gemeinsamen Deploy `deploy.cmd backup`. Eine lokale Datenbank lief nicht, die Migration ist daher nur gelesen, nicht ausgeführt.

Abweichungen und Ergänzungen:

- `preview_links` hat zusätzlich `mission_id` (Einstieg in eine Mission) und `validation` (Prüfbericht für `get_preview_report`).
- Zusätzliche Route `GET /api/draft-preview/{token}` liefert Welt, Release-ID des Pakets, Ablauf und `mission_id`; das Frontend braucht sie zum Start. Der README-Kontrakt nannte `/preview/{token}`, geändert auf `/draft-preview/{token}`.
- Pro Konto höchstens zehn gültige Links (`quota_exceeded`); Links und Pakete, die seit einem Tag abgelaufen sind, räumt jeder `preview_draft`-Aufruf auf (höchstens 20 je Lauf). Einreichungen sind nie betroffen.
- Das Paket entsteht über `Releases::package` mit dem Scope `preview:read`; der Prüfhash wird nicht verlangt, die Vollprüfung ohne Blocker schon. Ein Entwurf mit veralteter Basis ergibt wie beim Einreichen `base_conflict`.
- Vorschau-Modus im Frontend: Spielstand, Erfolge, Statistik und Laufstart laufen über `GameStateService.playerKey` (in der Vorschau die Kennung 0, kein echtes Profil); Schreibwege (`PUT`/`POST`, sessionStorage/localStorage) sind dort abgeschaltet. „Vorschau beenden“ lädt die App neu.
- Fehlerberichte: Abruffehler (Interceptor), unbehandelte Fehler (`ErrorHandler`), Bild-/Tonelemente (`error` im Capture) und Aufnahmen der Vorlesefunktion; je Art und Ziel höchstens einmal pro Minute, serverseitig höchstens 200 je Link.

Für Phase 10: Zugriff auf Vorschaulinks eingereichter Beiträge liegt als Hinweis in `DraftPreview::open`.

**20.12.2026 · Serverprobe.** `tools/m2/probes/acceptance.mjs` Punkt 59: Vorschau für den Owner abrufbar, fremde Sitzung und geratenes Token ergeben 404. Punkt 60: erratene Beitragsvorschau 404. Das Spiel der Vorschau im Browser mit Netzwerkprotokoll ist nicht belegt.
