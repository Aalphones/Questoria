# Phase 5 – Autorenwerkzeuge lokal freischalten

## Kontext

[Vertrag und Reihenfolge](README.md) · backend/src/Mcp/{Registry,Tool,Schema,McpController}.php, backend/src/Auth/, backend/src/OAuth/, M0 REPORT und ADR-027. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ein echter Client kann nach OAuth die Fähigkeiten erfragen und nur eigene Entwürfe bearbeiten. Cookie allein, widerrufenes Token und unzureichender Scope erlauben keinen Schreibzugriff. Beide Welten bleiben getrennt.

## Umsetzung

- [ ] Bestehenden Streamable-HTTP-Endpunkt und OAuth-Flow erweitern. Zustimmungsanzeige und Tokenprüfung auf die M1-Scopes abstimmen. Alte Tokens bleiben lesend. Ablauf, Widerruf und Ressourcenbindung berücksichtigen. Schreibwerkzeuge nur in explizit lokaler Umgebung mit Staging-Datenbank registrieren und ausführen.
- [ ] Alle Werkzeuge aus dem README an die Dienste binden. Ein- und Ausgabeschemas, Annotationen, Seitennavigation, Fehlerausgabe und Limits aus dem Vertrag liefern. M0-Bildprobe von regulären Werkzeugen trennen. Lokale Einrichtung für Codex und Claude Code ohne Zugangsdaten dokumentieren.
- [ ] Mit getrennten OAuth-Kontexten zwei private Testwelten gleichen Slugs mit erstem Gebiet ausschließlich per MCP anlegen. IDs und Revisionen lokal für den weiteren Durchlauf festhalten. Keine Produktionsinhalte importieren.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
