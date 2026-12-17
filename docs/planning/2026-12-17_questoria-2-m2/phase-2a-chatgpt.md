# Phase 2a – ChatGPT anbinden und eine Welt bauen lassen

## Kontext

[Kontrakt](README.md) · Report-Back von [Phase 1](phase-1-remote.md) (Protokoll abgelehnter Rücksprungadressen, Zustimmungsseite, Kontoseite) und [Phase 2](phase-2-release.md) (Ablauf Entwurf → Review → Veröffentlichen, Weg der Medien in der Probe-Welt) · `backend/src/OAuth/ClientRegistry.php` (`MCP_HTTPS_REDIRECTS`), `backend/src/OAuth/Consent.php`, `backend/src/OAuth/Discovery.php`, `backend/src/OAuth/GrantService.php` (Refresh-Token nur mit `offline_access`), `backend/src/Mcp/Tool.php` (Pflicht-Annotationen inklusive `readOnlyHint`) · `deploy.env` (nie committen) · `data/_authoring/README.md`, `data/_authoring/LLM_WORLD_BUILDER_PROMPT.md` · Masterplan § 5.5 (`_meta["openai/fileParams"]`) und § 5.7 („Client-Realität“).

Anbieter-Doku, Stand 17.12.2026, widersprüchlich: Der Developer-Mode-Leitfaden von OpenAI (https://developers.openai.com/api/docs/guides/developer-mode) nennt Plus, Pro, Business, Enterprise und Education und erlaubt Schreibwerkzeuge mit Bestätigung. Der Hilfeartikel https://help.openai.com/en/articles/12584461-developer-mode-and-full-mcp-connectors-in-chatgpt nennt volle MCP-Unterstützung mit Schreibaktionen für Business, Enterprise und Edu. Ohne `offline_access` verliert ChatGPT laut Leitfaden den Zugriff nach Ablauf der ersten Anmeldung.

Diese Phase zieht den ChatGPT-Teil aus [Phase 13](phase-13-clients.md) nach vorn. Bilder aus dem Chat hochladen kann ChatGPT erst ab Phase 4; das prüft weiterhin Phase 13.

## Akzeptanzkriterien

- ChatGPT ist mit Saschas Konto als eigener Connector mit `https://questoria.info/mcp` per OAuth verbunden. Die Kontoseite (Phase 1) zeigt die Verbindung mit Name, Host, Scopes und letztem Zugriff. Das Token trägt `offline_access`, oder das Report-Back nennt, warum nicht.
- Aus einem ChatGPT-Chat legt A eine Welt mit `art_style`, einem Gebiet und einer Mission an, `validate_draft(full)` meldet null Blocker, `submit_for_review` und `publish_release` laufen aus ChatGPT. Die Welt ist danach auf questoria.info im Browser bis zum Missionsabschluss spielbar (Screenshot).
- Geht das mit diesem Konto nicht, steht im Report-Back die Ursache mit Quelle, Datum und dem Wortlaut der Fehlermeldung, und nichts wird zugesagt.
- `data/_authoring/CLIENTS.md` (neu) beschreibt für ChatGPT Schritt für Schritt das Verbinden, die nötigen Scopes und was mit Dateien geht und was nicht.

## Umsetzung

Station 1 (Agent, vor Saschas Schritt):

- [ ] Beide Quellen oben erneut lesen, Stand und Wortlaut zur Kontoberechtigung im Report-Back festhalten.
- [ ] Die Rücksprungadresse, die ChatGPT laut Doku verwendet, in `deploy.env` an `MCP_HTTPS_REDIRECTS` anhängen (kommagetrennt, keine anderen Werte ändern). Steht sie in keiner Quelle, nichts eintragen; dann liefert das Protokoll aus Phase 1 sie beim ersten Versuch.
- [ ] Prüfen, dass `tools/list` auf dem Server für jedes Schreibwerkzeug `readOnlyHint: false` und für jedes Lesewerkzeug `readOnlyHint: true` liefert (ChatGPT behandelt Werkzeuge ohne Kennzeichen als Schreibwerkzeug).
- [ ] `data/_authoring/CLIENTS.md` mit dem ChatGPT-Abschnitt anlegen: Developer Mode einschalten (Einstellungen → Apps → Erweitert), Connector mit `https://questoria.info/mcp` und OAuth anlegen, auf der Zustimmungsseite die vorausgewählten Scopes plus `release:publish` anhaken, im Chat den Connector auswählen.
- [ ] Sascha den einen Deploy-Befehl für Phase 2 und 2a nennen (Phase 2 ist bis dahin nur committet, nicht deployt), mit `deploy.cmd backup` davor, wenn Phase 2 eine Migration bringt.

Station 2 (Sascha):

- [ ] Den genannten Deploy ausführen.
- [ ] Connector in ChatGPT nach `CLIENTS.md` anlegen, Anmeldung als A bestätigen.
- [ ] Im Chat den Auftrag aus `CLIENTS.md` („Beispielauftrag“) geben: Welt mit Stilsatz, einem Gebiet, einer Mission anlegen, prüfen, zur Prüfung einreichen, veröffentlichen. Schreibbestätigungen in ChatGPT zulassen. Scheitert etwas, Fehlermeldung kopieren.

Station 3 (Agent) läuft als Teil der Schlussprobe in [Phase 2b](phase-2b-m1-server.md). Scheiterte die Anmeldung an der Rücksprungadresse, liest sie die Adresse aus dem Protokoll, trägt sie ein, nennt den Deploy-Befehl und hält an:

- [ ] Auf dem Server belegen: Verbindung in `GET /api/account/apps`, Scopes des Tokens, Entwurfsrevision, Prüfbericht, Release-ID. Welt im Browser bis zum Missionsabschluss spielen, Screenshot.
- [ ] Braucht die Mission Medien und ChatGPT kann vor Phase 4 keine liefern: Medien auf demselben Weg ergänzen, den die Probe-Welt in Phase 2 genutzt hat, und das im Report-Back als Restgrenze nennen.
- [ ] Report-Back: ChatGPT-Konto-Art, Datum, Rücksprungadresse, Scopes, IDs, Screenshot-Pfad, offene Grenzen. `CLIENTS.md` an den tatsächlichen Ablauf anpassen. Phasenstand in README und `STATE.md`.

## Report-Back
