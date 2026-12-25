# Phase 6 · Der Server erklärt sich selbst

Ein Agent ohne Kenntnis des Repositorys soll nach dem Verbinden wissen, was er darf und wie er vorgeht.

## Kontext

[Kontrakt](README.md#kontrakt) · [Konzept](../2026-12-25_mcp-first-konzept.md) Abschnitt zum selbstbeschreibenden Server. B/Mcp/{McpController,Protocol,DocumentTools,Registry,MechanicGuide}.php, B/Documents/Documents.php, B/Migrations/sql/041_guides.sql (Muster für Startfassungen), T/README.md, T/CLIENTS.md.

## Umsetzung

- [ ] `instructions` in `initialize` und `server/discover` je Rolle: der Text des Leitfadens `mcp-start`, gefolgt von einer Zeile mit Rolle und dem Hinweis auf `get_agent_guide`. Fehlt der Leitfaden, gilt `DocumentTools::GUIDE_HINT`. Höchstens 2000 Zeichen.
- [ ] `get_agent_guide(topic?)`: Rolle, wirksame Rechte, die mit diesen Rechten möglichen Abläufe, bei Entwicklungsrechten die Zahl offener Aufträge und wartender Freigaben, und der Text zum Thema (`bauen`, `entwicklung`, `verwaltung`; ohne Thema eine Übersicht). Nennt nur Werkzeuge, die der Aufrufer tatsächlich sieht.
- [ ] Migration mit Startfassungen der Leitfäden `mcp-start`, `entwicklung`, `verwaltung`. Spätere Deploys überschreiben sie nicht. Der Leitfaden `ablauf` bleibt der für `bauen`.
- [ ] `get_capabilities` nennt `in_development`: Titel angenommener, noch nicht erledigter Vorschläge. So fordert niemand doppelt an, was schon läuft. Nur für Konten mit `development:read`, gefiltert nach deren Sichtbarkeit.
- [ ] T/CLIENTS.md um Rollen, neue Rechte und den Ablauf „vom Telefon freigeben, am Rechner bauen“ ergänzen.

## Abnahmekriterien

- [ ] Autor und Betreiber bekommen lokal unterschiedliche Anleitungen; keine nennt ein Werkzeug, das `tools/list` für sie nicht zeigt.
- [ ] Die drei Leitfäden erscheinen im Browser unter „Designregeln“ und sind dort änderbar.
- [ ] `composer lint` ist grün.

## Report-Back
