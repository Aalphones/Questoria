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

- [x] Beide Quellen oben erneut lesen, Stand und Wortlaut zur Kontoberechtigung im Report-Back festhalten.
- [x] Die Rücksprungadresse, die ChatGPT laut Doku verwendet, in `deploy.env` an `MCP_HTTPS_REDIRECTS` anhängen (kommagetrennt, keine anderen Werte ändern). Steht sie in keiner Quelle, nichts eintragen; dann liefert das Protokoll aus Phase 1 sie beim ersten Versuch. — Steht in keiner der beiden Quellen, nichts eingetragen.
- [x] Prüfen, dass `tools/list` auf dem Server für jedes Schreibwerkzeug `readOnlyHint: false` und für jedes Lesewerkzeug `readOnlyHint: true` liefert (ChatGPT behandelt Werkzeuge ohne Kennzeichen als Schreibwerkzeug). — Am Code geprüft, nicht am Server (Probe gesammelt in 2b).
- [x] `data/_authoring/CLIENTS.md` mit dem ChatGPT-Abschnitt anlegen: Developer Mode einschalten (Einstellungen → Apps → Erweitert), Connector mit `https://questoria.info/mcp` und OAuth anlegen, auf der Zustimmungsseite die vorausgewählten Scopes plus `release:publish` anhaken, im Chat den Connector auswählen.
- [x] Sascha den einen Deploy-Befehl für Phase 2 und 2a nennen (Phase 2 ist bis dahin nur committet, nicht deployt), mit `deploy.cmd backup` davor, wenn Phase 2 eine Migration bringt. — Migration 028: `cmd /c "deploy.cmd backup < NUL"`, danach `cmd /c "deploy.cmd < NUL"` (Gesamtdeploy).

Station 2 (Sascha):

- [x] Den genannten Deploy ausführen. — erledigt (Gesamtdeploy 20.12.2026).
- [ ] Connector in ChatGPT nach `CLIENTS.md` anlegen, Anmeldung als A bestätigen. — Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [ ] Im Chat den Auftrag aus `CLIENTS.md` („Beispielauftrag“) geben: Welt mit Stilsatz, einem Gebiet, einer Mission anlegen, prüfen, zur Prüfung einreichen, veröffentlichen. Schreibbestätigungen in ChatGPT zulassen. Scheitert etwas, Fehlermeldung kopieren. — Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).

Station 3 (Agent) läuft als Teil der Schlussprobe in [Phase 2b](phase-2b-m1-server.md). Scheiterte die Anmeldung an der Rücksprungadresse, liest sie die Adresse aus dem Protokoll, trägt sie ein, nennt den Deploy-Befehl und hält an:

- [ ] Auf dem Server belegen: Verbindung in `GET /api/account/apps`, Scopes des Tokens, Entwurfsrevision, Prüfbericht, Release-ID. Welt im Browser bis zum Missionsabschluss spielen, Screenshot. — Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [x] Braucht die Mission Medien und ChatGPT kann vor Phase 4 keine liefern: Medien auf demselben Weg ergänzen, den die Probe-Welt in Phase 2 genutzt hat, und das im Report-Back als Restgrenze nennen. — entfällt: Medien gehen seit Phase 4 über `finalize_asset_upload` mit `content_base64`.
- [ ] Report-Back: ChatGPT-Konto-Art, Datum, Rücksprungadresse, Scopes, IDs, Screenshot-Pfad, offene Grenzen. `CLIENTS.md` an den tatsächlichen Ablauf anpassen. Phasenstand in README und `STATE.md`. — Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).

## Report-Back

Station 1 (17.12.2026):

- **Kontoart:** Die beiden Seiten stimmen anders als oben vermutet nicht gegeneinander, sondern sind unvollständig. Hilfeartikel: „full MCP support are available for ChatGPT Business and Enterprise/Edu customers on ChatGPT web“, bei Business nur Admins und Owner. Developer-Leitfaden: nennt keine Kontoarten. Plus, Pro, Free stehen in keiner Quelle, weder erlaubt noch ausgeschlossen. Ob Saschas Konto Schreibwerkzeuge anlegen darf, ist offen.
- **Menüpfad:** Die Quellen nennen Plugins → „Add custom MCP server“ (Leitfaden) beziehungsweise Workspace-Einstellungen → Apps → Create (Hilfeartikel, älterer Weg). „Einstellungen → Apps → Erweitert“ steht in keiner. Hilfeartikel: Developer Mode muss nicht zuerst eingeschaltet werden. `CLIENTS.md` nennt beide Wege.
- **Rücksprungadresse:** in keiner Quelle, nichts in `deploy.env` eingetragen. Scheitert die Anmeldung, liefert das Fehlerprotokoll (Phase 1) die Adresse in 2b.
- **`offline_access`:** laut Hilfeartikel nötig, sonst „ChatGPT may lose access after the original authorization expires“. Questoria bietet es in der Discovery an (`Discovery.php:50`) und zeigt die Zeile auf der Zustimmungsseite, wenn der Client es anfordert (`Consent.php:83`).
- **`readOnlyHint`:** am Code geprüft (`Tool.php:50-61`, `AuthorTools.php:106-110`): lesende Werkzeuge `true`, `begin_draft`, `export_draft`, `submit_for_review` und alle übrigen Schreibwerkzeuge `false`. Die beiden Testwerkzeuge in `Registry.php` stehen ebenfalls auf `false`. Leitfaden: „Tools without this hint are treated as write actions“, Schreibaktionen verlangen standardmäßig Bestätigung. Serverseitig nicht abgefragt.
- **Dateien:** `openai/fileParams` steht in keiner der beiden Seiten.
- **Zustimmungsseite:** vorausgewählt sind `content:read`, `draft:write`, `assets:write`, `preview:read`, `release:submit` (plus Beitrags- und Meldungsrechte); `release:publish` ist nie vorausgewählt und muss angehakt werden.
- **Doku:** `data/_authoring/CLIENTS.md` angelegt (Verbinden, Rechte, Bestätigungen, Dateien, Beispielauftrag), in der Dateitabelle von `data/_authoring/README.md` verlinkt.
- **Deploy für 2r und 2a:** wegen Migration 028 erst `cmd /c "deploy.cmd backup < NUL"`, nach erfolgreicher Sicherung `cmd /c "deploy.cmd < NUL"` im Projektstamm. Ein Deploy, `deploy.env` unverändert.

Station 3, Teil (17.12.2026, in Phase 2b, Belege aus dem Datenbankabzug von 15:27 UTC):

- **Verbindung:** ChatGPT hat sich als Client „ChatGPT“ registriert, Rücksprungadresse `https://chatgpt.com/connector_platform_oauth_redirect` (stand schon in `MCP_HTTPS_REDIRECTS`). Zwei Zustimmungen von A in `audit_log`, die zweite nach dem Deploy. Das aktive Token wurde bis sieben Minuten nach der Anmeldung genutzt. Kontoart: von Sascha nicht genannt, die Anlage gelang.
- **Rechte:** Beide Tokens tragen nur `content:read draft:write preview:read`, auch das nach dem Deploy. ChatGPT fragt beim erneuten Anmelden die Rechteliste vom ersten Verbinden an (vor dem Deploy) und bekam deshalb kein `release:submit` und `release:publish`. Die Discovery bietet beides inzwischen an. Abhilfe: Connector löschen und neu anlegen, steht jetzt in `CLIENTS.md`.
- **`offline_access`:** fehlt, weil ChatGPT es nicht angefordert hat. Vermutete Ursache: ChatGPT übernimmt die Rechte aus der Ressourcen-Discovery, und dort steht `offline_access` nicht, nur in der des Anmeldeservers. Nicht geändert, Befund für Phase 13 in `FINDINGS.md`.
- **Welten:** Konto A hat zwei reservierte Welten „Die Wächter von Paris“ (Entwürfe `4f79…` und `4ba4…`, je Revision 2, kein Review). Welcher Client sie angelegt hat, speichert der Server nicht; ChatGPT und Codex waren am 17.12. mit A verbunden. Die Entwürfe verweisen auf Dateinamen wie `paris.png` statt auf Medien der Welt und könnten auch mit Rechten nicht eingereicht werden.
- **`readOnlyHint`:** am Server per `tools/list` bestätigt.
- **Offen, in Phase 14:** Connector neu anlegen, Welt aus ChatGPT einreichen und veröffentlichen (braucht Medien aus Phase 4), im Browser spielen mit Screenshot, Kontoseite mit der neuen Verbindung.

**20.12.2026 · Station 3 nicht durchgeführt.** Sascha hat entschieden, M2 ohne den Slice aus einem Chat-Client abzuschließen. Die ChatGPT-Welten „Die Wächter von Paris“ (Entwürfe von Konto A, eine mit 35 Missionen) bleiben auf dem Server unverändert. Station 3 (Connector neu anlegen, einreichen, veröffentlichen, spielen) und die `offline_access`-Frage aus FINDINGS sind ein Follow-up.
