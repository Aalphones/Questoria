# Phase 13 – Chat-Clients verbinden und Toolkit abgleichen

## Kontext

[Kontrakt](README.md) · ADR-027 (Messergebnis M0, offene Web-Clients) · Masterplan § 5.5 (ChatGPT-Dateiparameter `_meta["openai/fileParams"]`, „Vor Zusage … End-to-End-Test mit genau diesem Client“), § 5.7 („Client-Realität“, Stand 14.12.2026) · `backend/src/OAuth/ClientRegistry.php` (Protokoll abgelehnter Rücksprungadressen aus Phase 1), `deploy.env` (`MCP_HTTPS_REDIRECTS`), `data/_authoring/README.md`, `LLM_WORLD_BUILDER_PROMPT.md`, `JSON_SCHEMA_REFERENCE.md`, `ASSET_REQUIREMENTS.md`, `AGENTS.md`, `docs/code-map.md`, `docs/glossary.md`.

In dieser Phase muss Sascha einmal je Chat-Client die Anmeldung im Browser bestätigen. Alles andere läuft ohne ihn.

## Akzeptanzkriterien

- claude.ai ist als eigener Connector mit `https://questoria.info/mcp` verbunden. Aus einem Chat ruft Claude `get_capabilities` auf, lädt ein im Chat vorliegendes kleines Bild inline hoch und stellt einen Bildauftrag ein, den der Worker erledigt. Das Bild ist danach als Asset der Welt sichtbar.
- ChatGPT (verbunden seit [Phase 2a](phase-2a-chatgpt.md)): dieselbe Probe wie bei claude.ai ist belegt, oder die Ursache, warum Upload oder Auftrag mit diesem Konto nicht gehen, ist mit Quelle und Datum dokumentiert. Der Dateiparameter-Weg wird nur geprüft, wenn die Verbindung aus Phase 2a steht.
- Codex CLI und Claude Code verbinden sich remote und rufen `get_identity` auf.
- `data/_authoring/CLIENTS.md` beschreibt für jeden Client Schritt für Schritt das Verbinden, die nötigen Scopes und was mit Dateien geht und was nicht. Toolkit, `AGENTS.md` und Code-Map stimmen mit dem gebauten Stand überein.

## Umsetzung

- [ ] claude.ai: Sascha fügt unter Einstellungen → Connectors einen eigenen Connector mit `https://questoria.info/mcp` hinzu und bestätigt die Anmeldung. Schlägt die Registrierung wegen der Rücksprungadresse fehl, Adresse aus dem Fehlerprotokoll (Phase 1) in `MCP_HTTPS_REDIRECTS` übernehmen, Deploy backend, erneut.
- [ ] Probe in claude.ai: `get_capabilities`, kleines Bild per `finalize_asset_upload` mit `content_base64`, `request_asset_generation`, Worker läuft, `get_job_status` bis `ready`. Ergebnis mit Asset-IDs im Report-Back.
- [ ] ChatGPT: Verbindung aus Phase 2a weiterverwenden (bei abgelaufener Anmeldung neu verbinden nach `CLIENTS.md`). Dieselbe Probe wie bei claude.ai; zusätzlich prüfen, ob ein im Chat erzeugtes Bild über `_meta["openai/fileParams"]` ohne Zwischenschritt ankommt. Bei Misserfolg Ursache dokumentieren, nichts zusagen.
- [ ] Codex CLI und Claude Code remote verbinden (`codex mcp add`, `claude mcp add --transport http`), `get_identity`.
- [ ] `data/_authoring/CLIENTS.md` (seit Phase 2a mit ChatGPT-Abschnitt) um die übrigen Clients ergänzen. `data/_authoring/README.md`: Gesamtablauf remote (Welt anlegen, Kanon, Gebiete, Missionen, Medien hochladen oder beauftragen, Vorschau, Review, Veröffentlichen, Teilen, Beiträge). `LLM_WORLD_BUILDER_PROMPT.md` auf die Remote-Werkzeuge umstellen. `AGENTS.md`: Content-Repository-Absatz, Doc-Index (`docs/operations/`), Hinweis auf `tools/worker/`. `docs/code-map.md` vollständig nachziehen.
- [ ] Phasenstand in README und `STATE.md`.

## Report-Back
