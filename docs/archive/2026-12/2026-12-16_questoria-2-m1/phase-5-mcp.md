# Phase 5 – Autorenwerkzeuge lokal freischalten

## Kontext

[Vertrag und Reihenfolge](README.md) · backend/src/Mcp/{Registry,Tool,Schema,McpController}.php, backend/src/Auth/, backend/src/OAuth/, M0 REPORT und ADR-027. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ein echter Client kann nach OAuth die Fähigkeiten erfragen und nur eigene Entwürfe bearbeiten. Cookie allein, widerrufenes Token und unzureichender Scope erlauben keinen Schreibzugriff. Beide Welten bleiben getrennt.

## Umsetzung

- [ ] Zu Beginn Codex oder Claude Code starten und mit einem kurzen Modellaufruf die aktive Client-Anmeldung prüfen. Sobald die lokalen Autorenwerkzeuge verfügbar sind, im selben Client nach Questoria-OAuth die Werkzeugliste abrufen. Client und Ergebnis dokumentieren. Schlägt die Probe fehl, den Nachweis im echten Client als offen führen.
- [x] Bestehenden Streamable-HTTP-Endpunkt und OAuth-Flow erweitern. Zustimmungsanzeige und Tokenprüfung auf die M1-Scopes abstimmen. Alte Tokens bleiben lesend. Ablauf, Widerruf und Ressourcenbindung berücksichtigen. Schreibwerkzeuge nur in explizit lokaler Umgebung mit Staging-Datenbank registrieren und ausführen.
- [x] Alle Werkzeuge aus dem README an die Dienste binden. Ein- und Ausgabeschemas, Annotationen, Seitennavigation, Fehlerausgabe und Limits aus dem Vertrag liefern. M0-Bildprobe von regulären Werkzeugen trennen. Lokale Einrichtung für Codex und Claude Code ohne Zugangsdaten dokumentieren.
- [x] Mit getrennten OAuth-Kontexten zwei private Testwelten gleichen Slugs mit erstem Gebiet ausschließlich per MCP anlegen. IDs und Revisionen lokal für den weiteren Durchlauf festhalten. Keine Produktionsinhalte importieren.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**complete · 16.12.2026.** Der JavaScript-Client aus dem MCP-SDK hat den lokalen Streamable-HTTP-Endpunkt mit getrennten OAuth-Anmeldungen und PKCE verwendet. A und B erhielten je 17 Werkzeuge und legten über `begin_draft` und `apply_changes` jeweils eine private Welt mit Slug `m1-insel` und einem Gebiet an. Beide stehen auf Revision 1. Nach dem Neustart lieferte jede eigene Liste genau eine Welt. Für A ergab der Vergleich zwei neue Objekte. Die schnelle Prüfung war aufrufbar. Die lokalen IDs und Revisionen liegen in der Sitzungsdatei `worlds.json` außerhalb des Repositories.

B erhielt beim Lesen und Ändern von A jeweils `not_found`. Nur A sah beim Revisionskonflikt die aktuelle Revision. Mit reinem Leserecht waren 11 Werkzeuge sichtbar und eine direkte Reservierung wurde abgewiesen. Spieleranmeldung 200, derselbe Cookie allein am MCP-Endpunkt 401. Falsche Ressource beim Codeaustausch 400, abgelaufener Zugriff 401, Verlängerung mit unveränderten Rechten erfolgreich. Nach Widerruf erhielten alle drei Verbindungen 401. PHP-CS-Fixer meldete keine Abweichung in 68 Dateien.

Die Anleitung für beide Clients steht im [Backend-Handbuch](../../../../backend/README.md). Der M1-Durchlauf mit Codex oder Claude Code bleibt Teil der Endabnahme. Die Beispielgebiete brauchen vor der Vollprüfung noch eigene Medien und Missionen. Das Weltschema enthält keine Tags. `export_draft` folgt gemäß [Phase 6](phase-6-export.md) zusammen mit dem Paketdienst. Kein Produktivdeploy.
