# Phase 5 · Leitfäden mit Vorschlägen und Freigabe

## Kontext

[Kontrakt](README.md) (Leitfäden, Werkzeuge, Routen) · `B/Documents/Documents.php`, `B/Mcp/DocumentTools.php` und die Migration aus Phase 4, B/Mcp/McpController.php, B/Mcp/Registry.php, B/Auth/{Scopes,Audit}.php, B/OAuth/Consent.php, [Feedback zur Oberfläche](../2026-12-22_oberflaeche-neu/FEEDBACK.md), `data/_authoring/{ASSET_SOURCES.md,README.md,LLM_WORLD_BUILDER_PROMPT.md}`, [AGENTS.md](../../../AGENTS.md) „Assets aus freien Vorlagen“.

Vault: `systeme/mysql.md` und `protokolle/mcp.md` → Fehlerklassen (wie Phase 4).

## Umsetzung

- [ ] `Documents`: Leitfäden lesen mit Verlauf; Vorschlag anlegen; Betreiber übernimmt oder lehnt ab; Betreiber speichert und archiviert direkt. Übernehmen schreibt eine neue Version mit Vorschlagendem und Freigebendem in einer Transaktion. Passt `base_version` nicht mehr zur aktuellen Version, bleibt der Vorschlag offen und die Antwort ist 409.
- [ ] Grenzen: höchstens 10 offene Vorschläge je Konto, `body` höchstens 131072 Byte.
- [ ] Recht `guide:propose` wie in Phase 4 (Scopes, Consent). Lesen der Leitfäden braucht nur `content:read`.
- [ ] Werkzeuge `list_guides`, `get_guide`, `propose_guide_change`, `list_guide_proposals`. Kein Werkzeug übernimmt, ändert oder löscht einen Leitfaden.
- [ ] `McpController`: `initialize` und `server/discover` liefern `instructions`: „Vor dem Bauen list_guides aufrufen und den Leitfaden ablauf lesen.“ Die Beschreibung von `get_capabilities` erhält denselben Satz.
- [ ] Browser-Routen für Leitfäden in `B/Controllers/GuideController.php`; `/api/admin/*` antwortet Nichtbetreibern 404 (gleiche Prüfung wie `UserAdminController`).
- [ ] `Audit`: `guide.approve`, `guide.reject`, `guide.save`, `guide.archive`.
- [ ] Startinhalt als eigene Migration (`INSERT IGNORE`, Version 1, Verfasser „Questoria“), jeder Text höchstens eine Bildschirmseite Kernregeln:
  - `ablauf`: Konzept anlegen (`save_concept`), mit dem Nutzer abstimmen, Leitfäden lesen, erst dann `begin_draft`; danach `world_id` am Konzept setzen. Empfehlung, keine Sperre.
  - `designregeln`: aus dem Feedback zur Oberfläche als Regeln für Weltenbauer formuliert (keine Mission aus einem einzelnen Rätsel; keine Materialsperre ohne erreichbaren nächsten Zug; Figuren passen in Licht und Größe zur Szene; Ortsnamen und Zahlen nur einmal nennen). Grenzwerte, die `get_capabilities` liefert, nicht abschreiben.
  - `konzeptvorlage`: Gliederung (Idee, Spielgefühl, Ablauf, Orte, Figuren, Mechaniken aus `get_capabilities`, Bildstil als englischer Satz, Asset-Bedarfsliste mit Quelle, Urheber, Lizenz, nötigen Änderungen, Zielformat, offene Fragen).
  - `asset-quellen`: Lizenzregeln und die geprüften Quellen aus `ASSET_SOURCES.md`.
- [ ] `ASSET_SOURCES.md` auf einen Verweis auf den Leitfaden `asset-quellen` kürzen; `AGENTS.md` („Assets aus freien Vorlagen“) und das Toolkit-README zeigen auf `get_guide` und `propose_guide_change`. Der Leitfaden ist ab jetzt die einzige Fassung.

## Abnahmekriterien

- [ ] Ein MCP-Aufruf ändert keinen Leitfaden: nach `propose_guide_change` liefert `get_guide` unverändert die alte Version.
- [ ] Freigabe im Browser-Aufruf des Betreibers erzeugt Version n+1 mit beiden Namen im Verlauf; Ablehnen mit Grund ist über `list_guide_proposals` lesbar.
- [ ] Nichtbetreiber erhalten auf allen `/api/admin/*`-Routen 404.
- [ ] MCP-Antworten enthalten Kontonummern, nie Anzeigename, Anmeldename oder E-Mail.
- [ ] Löscht der Betreiber den Vorschlagenden, bleibt der Verlauf mit gespeichertem Namen lesbar.
- [ ] `composer lint` grün.

## Report-Back
