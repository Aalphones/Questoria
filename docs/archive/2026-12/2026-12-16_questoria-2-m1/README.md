# Questoria 2.0 – M1 · Private Welten per MCP erstellen und lokal spielen

[Masterplan § 9 M1](../../../planning/QUESTORIA_2_MASTERPLAN.md) · [M0-Bericht](../../../planning/2026-12-14_questoria-2-m0/REPORT.md) · [Entscheidungen 026–032](../../../decisions/). Abgeschlossen 17.12.2026. Reihenfolge verbindlich, jede Phase übernimmt die Ergebnisse der vorherigen.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Spielbare Inhalte beschreiben](phase-1-schema.md) | standard | complete |
| 2 | [Accounts und Weltbesitz trennen](phase-2-besitz.md) | heikel | complete |
| 3 | [Entwürfe atomar bearbeiten](phase-3-kern.md) | heikel | complete |
| 4 | [Medien registrieren und Entwürfe validieren](phase-4-medien.md) | heikel | complete |
| 5 | [Autorenwerkzeuge lokal freischalten](phase-5-mcp.md) | heikel | complete |
| 6 | [Lokale Releases und Entwicklervorschau erzeugen](phase-6-export.md) | heikel | complete |
| 7 | [Katalog und Dateien geschützt ausliefern](phase-7-auslieferung.md) | heikel | complete |
| 8 | [Karte und Mission an Releases binden](phase-8-client.md) | standard | complete |
| 9 | [Spielstände konfliktfest fortsetzen](phase-9-save.md) | heikel | complete |
| 10 | [Zwei Missionen spielen und M1 abschließen](phase-10-abnahme.md) | standard | complete, Restbelege nach M2 verschoben |

## Kontrakt

M0 hat Vorrang. Lokal läuft der vorhandene PHP-MCP-Kern mit OAuth über Streamable HTTP (im Betrieb HTTPS). MySQL ist die gemeinsame Quelle für Identität, Rechte und Revisionen. Keine zweite stdio-Implementierung. Die lokale Vorschau nutzt einen isolierten Release-Import, damit die Spieler-API ausschließlich unveränderliche Daten liest. Der zusätzliche Kopiervorgang verhindert Mischstände beim Bearbeiten. Keine Produktion, Community, Beitragsannahme, Uploads, Generatoren, Basiswirtschaft, neuen Mechaniken oder Rendererarbeiten. Babylon.js/WebGL2, Lightmap aus Blender/Cycles und isometrisches 3D bleiben gesetzt. Tablet und freies Spiel sind offene M0-Messungen.

### Identität und Werkzeuge

Server-IDs sind opake Strings. world_id entspricht themeId, area einer Etappe bzw. Ortskarte, mission einer Episode. Zugriff erfordert Scope und Objektberechtigung. Token und Spielersitzung sind getrennt. Eingaben mit owner_id oder Dateipfaden ablehnen. Kontext ist genau eines von draft_id und release_id mit geprüfter Weltzugehörigkeit. Listen liefern items und next_cursor, an Kontext, Filter und Account gebunden. Rechte vor Zählung, Filterausgabe, Diff, Hash und Fehlerdetails anwenden.

| Scope | Werkzeuge und Eingaben | Ergebnis |
|---|---|---|
| content:read | get_identity(), get_capabilities(category?), get_schema(type, version) | eigener Account mit Rollen, Scopes und Quoten, unterstützte Typen und Limits samt Versionen bzw. Schema mit Beispiel und Referenzregeln |
| content:read | list_worlds(filter, query?, tags?, cursor?), get_world(world_id, context), list_content(context, kind, filter?, cursor?), get_content(context, kind, id) | eigene oder zum Spielen gewährte Welten mit Status, Weltübersicht mit Gebieten und Richtlinie, Objekte und Referenzen nur bei Leserecht auf Quelldaten |
| content:read | search_assets(world_id, role?, tags?, query?, cursor?), get_asset(asset_id, context) | zulässige Medien, Status und Metadaten, Vorschau zusätzlich nur mit preview:read |
| draft:write | begin_draft(world_id?, base_release?, purpose) | draft_id, world_id, revision 0. Ohne beide IDs neue Welt reservieren, sonst eigenes Basispaar verlangen |
| draft:write | create_world, upsert_area, upsert_mission, upsert_content jeweils (draft_id, expected_revision, idempotency_key, definition), bei upsert_content zusätzlich kind | create_world füllt genau einmal die Reservierung. Antwort mit IDs und neuer Revision |
| draft:write | apply_changes(draft_id, expected_revision, idempotency_key, operations[]) | geordnete Operationen mit op, definition und ggf. kind. Lokale Referenzen im Batch auf serverseitige IDs abbilden. Eine Revision für den gesamten Batch |
| content:read | validate_draft(draft_id, revision, level), get_draft_diff(draft_id, revision) | fast oder full mit blockers, warnings und hash bzw. Änderungen mit Auswirkungen auf Spielstände |
| preview:read | export_draft(draft_id, revision, hash) zusätzlich mit content:read, nur lokal | package_id und Manifest nach erfolgreicher Vollprüfung. Kein Publish |

Wiederholungsschlüssel pro Account und Draft mit Anfragehash speichern. Identische Wiederholung nach Rechteprüfung vor Revisionsvergleich beantworten, abweichende Verwendung ablehnen. Fachfehler als ToolResult mit isError und strukturierten Angaben code, path (JSON Pointer), message, hint, bei revision_conflict zusätzlich current_revision nur für Berechtigte. Fremd und unbekannt ergeben dasselbe not_found. Lesezugriff auf Spielinhalte ist keine Lizenz zur Wiederverwendung.

### Übergabe an das Spiel

- CLI validate(draft_id, revision, level), export(draft_id, revision, hash), preview-import(package_id, expected_active_release) verwenden denselben Kern. Manifest enthält release_id, world_id, schema_version, minimum_engine_version, Content- und Asset-Hashes, Vorgänger, Autor und Zeitpunkt. Dateien außerhalb des Webroots getrennt nach Entwurf, Paket und Release ablegen.
- GET /api/content/themes liefert gefilterten Katalog mit world_id und release_id. Bestehende GETs unter /api/content/themes/{themeId} einschließlich /episodes/{episodeId} und /events/{eventId} sowie neues /manifest verlangen ?release_id=… . Medien über GET /content/worlds/{world_id}/{release_id}/{asset_id}. Sitzung plus Welt- und Releaserecht, Cache-Control private, keine Daten bei Ausfall. Cache-Schlüssel enthalten Account, Welt, Release und Ressource. Avatare separat unter /content/avatars/{datei}.
- /api/profiles/{profileId}/savegames bleibt die Liste, /{themeId} der Einzelpfad. Antwort je Stand mit revision und Änderungszeit, PUT mit expected_revision (0 bei Anlage), Erfolg mit neuer revision, 409 mit current_revision ohne Änderung. Version 2 mit worldProgress.version 1, Release, Stufe und Ort im Save. Unbekannte Version 422, maximal 256 KiB. Gameplay bleibt im Browser.

### Risiken und Nachweise

- 🟡 Strato und Web-Clients bleiben unbelegt. Erst mit freigegebenem isoliertem Ziel und eigener Datenbank die Fernprobe aus M0 REPORT einschließlich Abrufkosten, Uploadgrenzen, Zeigerwechsel, Rückweg und Bereinigung durchführen. Keine lokalen Grenzwerte übertragen.
- 🟡 Beide Content-Weichen können auseinanderlaufen. Dieselbe geschützte Medienadresse über beide Einstiege vor und nach Grant-Entzug abrufen und Antwortkörper vergleichen.
- 🟡 Spielstandwechsel unter Last am selben Profil auf zwei Geräten mit gleicher Basisrevision und unterbrochenem Netz beobachten. Revision und Quittungen nach erneutem Laden vergleichen.

## Finale Akzeptanzkriterien

- [ ] A und B erstellen per Codex oder Claude Code getrennte private Welten gleichen Slugs mit eigenen Profilen. C spielt ausschließlich gewährte Releases. B erhält als späterer Contributor keine fremden Entwurfsrechte. Keine Offenlegung über IDs, Suche, Cursor, Assets, Jobs, Spielstände, Fehler oder Metadaten. — Teilweise: Welten, Slug-Trennung, geratene IDs, `owner_id`, Fehler und Grants für C belegt, aber mit dem SDK-Client statt Claude Code. Claude-Code-Lauf → M2 Phase 1, Cursor, fremde Spielstände und Contributor-Rolle → M2 Phase 14.
- [x] A baut und exportiert ausschließlich per MCP ein zweites Gebiet mit zwei Missionen. Lokaler Import, Kartenmarker, Abschluss, einmalige Belohnung, Freischaltung und Fortsetzen nach Neuladen funktionieren ohne missionsspezifische Codeänderung. B und das Basisrelease bleiben unverändert.
- [x] Unbekannter Eventtyp, falsche Variante, fehlendes Asset, ungültige Referenz und veraltete Änderung werden spätestens vor Export abgewiesen. Vollständiger Stand besteht Schema- und Referenzprüfung. Ein gescheiterter Batch ändert nichts.
- [x] Weder Entwurf noch Live-Schreibweg sind im normalen Spiel erreichbar. Zugriffsentzug, Releasewechsel während einer Mission, lokales Zurücksetzen und konkurrierende Saves erfüllen den Vertrag. Toolkit und dokumentierter Ablauf stimmen mit dem Client überein. — Abgleich mit Claude Code als Client folgt in M2 Phase 1.

## Summary

M1 ist am 17.12.2026 abgeschlossen. Private Welten entstehen per MCP als Entwurf, werden geprüft, als unveränderliches Paket exportiert, lokal als Release aktiviert und im Browser gespielt. Rechte, Besitz und Revisionen liegen in MySQL, Katalog und Medien prüfen bei jedem Abruf Welt- und Releaserecht, Spielstände sind revisionsgesichert. Der Autorenlauf mit einem echten Chat-Client und ein Teil der Zugriffsmatrix sind nach M2 verschoben.

## Files touched

`data/_authoring/schemas/`, `backend/src/Authoring/`, `backend/src/Mcp/`, `backend/src/OAuth/`, `backend/src/Auth/`, `backend/src/Services/ContentService.php`, `backend/bin/authoring.php`, `backend/bin/local-accounts.php`, Migrationen bis 026, `frontend/src/app/features/episode/`, `frontend/src/app/services/content.service.ts`, Spielstand-Dienste in Backend und Frontend, `backend/README.md`, `data/_authoring/README.md`.

## Commits

`760c51c` Schemata · `857f867` Spielrechte und Besitz · `2b9f693` Entwurfskern · `5244b49` Medien und Validierung · `ac11eb7` MCP mit lokaler OAuth-Freigabe · `b998164` Export und lokale Aktivierung · `9f18686` geschützte Auslieferung · `ba1d436` Client an Release gebunden · `aef19ee` Spielstände mit Revision · `64a9916` Teilabnahme · `495fe02` Client-Probe vor der Abnahme.

## Deviations from plan

- Abnahme mit dem JavaScript-Client aus dem MCP-SDK statt Codex oder Claude Code, weil die Anmeldung von Claude Code am 16.12.2026 abgelaufen und Codex nicht installiert war.
- M1 wurde mit offenen Pflichtbelegen abgeschlossen: Ab M2 wird direkt gegen questoria.info entwickelt, ein lokaler Wiederholungslauf hätte nichts belegt, was M2 Phase 1 nicht ohnehin auf dem Server belegt.

## Follow-ups

- Autorenlauf mit Claude Code (Anmeldung, Werkzeugliste, Entwurf) → [M2 Phase 1](../../../planning/2026-12-17_questoria-2-m2/phase-1-remote.md).
- Zugriffsmatrix: Cursor, fremde Spielstände, B als Contributor ohne fremde Entwurfsrechte → [M2 Phase 14](../../../planning/2026-12-17_questoria-2-m2/phase-14-abnahme.md).
- 🟡 Ungemessen: zwei Geräte mit Netzunterbrechung, Prozessabbruch zwischen Umbenennen und Commit, große Zahlenbereiche, persistierte Sammelkartenvergabe.
