# Phase 6 · Der Server erklärt sich selbst

Ein Agent ohne Kenntnis des Repositorys soll nach dem Verbinden wissen, was er darf und wie er vorgeht.

## Kontext

[Kontrakt](README.md#kontrakt) · [Konzept](../../../planning/2026-12-25_mcp-first-konzept.md) Abschnitt zum selbstbeschreibenden Server. B/Mcp/{McpController,Protocol,DocumentTools,Registry,MechanicGuide}.php, B/Documents/Documents.php, B/Migrations/sql/041_guides.sql (Muster für Startfassungen), T/README.md, T/CLIENTS.md.

## Umsetzung

- [x] `instructions` in `initialize` und `server/discover` je Rolle: der Text des Leitfadens `mcp-start`, gefolgt von einer Zeile mit Rolle und dem Hinweis auf `get_agent_guide`. Fehlt der Leitfaden, gilt `DocumentTools::GUIDE_HINT`. Höchstens 2000 Zeichen.
- [x] `get_agent_guide(topic?)`: Rolle, wirksame Rechte, die mit diesen Rechten möglichen Abläufe, bei Entwicklungsrechten die Zahl offener Aufträge und wartender Freigaben, und der Text zum Thema (`bauen`, `entwicklung`, `verwaltung`; ohne Thema eine Übersicht). Nennt nur Werkzeuge, die der Aufrufer tatsächlich sieht.
- [x] Migration mit Startfassungen der Leitfäden `mcp-start`, `entwicklung`, `verwaltung`. Spätere Deploys überschreiben sie nicht. Der Leitfaden `ablauf` bleibt der für `bauen`.
- [x] `get_capabilities` nennt `in_development`: Titel angenommener, noch nicht erledigter Vorschläge. So fordert niemand doppelt an, was schon läuft. Nur für Konten mit `development:read`, gefiltert nach deren Sichtbarkeit.
- [x] T/CLIENTS.md um Rollen, neue Rechte und den Ablauf „vom Telefon freigeben, am Rechner bauen“ ergänzen.

## Abnahmekriterien

- [x] Autor und Betreiber bekommen lokal unterschiedliche Anleitungen; keine nennt ein Werkzeug, das `tools/list` für sie nicht zeigt.
- [x] Die drei Leitfäden erscheinen im Browser unter „Designregeln“ und sind dort änderbar.
- [x] `composer lint` ist grün.

## Report-Back

Umgesetzt am 26.12.2026, nicht ausgeliefert. `Mcp/AgentGuide.php` baut die Anweisung beim Verbinden und `get_agent_guide`, Migration 047 legt die drei Leitfäden an.

Belegt lokal mit MySQL (24 Proben): Migration wiederholbar, Betreiber und Autor bekommen verschiedene Texte ohne fremde Werkzeugnamen, Spieler sehen keine Werkzeuge, `in_development` und die Zahlen sind nach Sichtbarkeit gefiltert, Ersatztext und Kürzung greifen. Prüfkette grün.

Die Proben rufen `Registry` direkt auf, nicht über HTTP. „Designregeln“ ist über den Code belegt (`Documents::guides` listet jeden nicht archivierten Leitfaden), nicht im Browser angesehen.

Entscheidung in der Umsetzung: Sichtbarkeit wird nicht je Thema, sondern je Zeile gefiltert. Eine Zeile mit unsichtbarem Werkzeug entfällt, in einer Überschrift der ganze Abschnitt; leere Überschriften fallen weg. Das gilt auch für selbst geänderte Leitfäden, deshalb je Gedanke eine Zeile.
