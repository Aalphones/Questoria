# 5 · PHP-MCP mit OAuth für Strato integrieren

## Kontext

[Gemeinsamer Vertrag](README.md), Autoren-ADR aus Phase 2, ADR 002, 003, 005, 008, `backend/src/`, `backend/public/`, `backend/composer.json` und `deploy.cmd`. Garage dient als Ausgangspunkt, weil es den DISPATCH-Kern bereits übernommen hat. Für projektspezifische Unterschiede Blog (DISPATCH) und Tresor heranziehen.

## Arbeitsschritte

- [ ] Aus Garage die benötigten Teile von `app/src/Mcp/`, `app/src/OAuth/` und `app/src/Auth/McpAuth.php` in Questoria integrieren. Routing, Konfiguration und MySQL-Schema an das Backend anpassen. Keine fremden Fachwerkzeuge, Konten oder Schlüssel übernehmen.
- [ ] Eigenen HTTP-Endpunkt mit OAuth-Metadaten und separater Autorenberechtigung einbinden. Initialisierung, Werkzeugliste und ein lesendes Werkzeug für die unterstützten Inhaltsformate liefern. Die Spieler-API und die Sitzungsprüfung für Medien bleiben unverändert.
- [ ] In der Testumgebung mit einem verfügbaren Client anmelden, Werkzeugliste und Inhaltsformate abrufen. Ohne Anmeldung, mit reiner Spielersitzung und nach Widerruf muss der Zugriff auf Autorenwerkzeuge scheitern. Einrichtung in `backend/README.md` dokumentieren.
- [ ] Im isolierten Strato-Testbereich ein neutrales Bild außerhalb des Webroots ablegen, Uploadgrenze und Prüfsumme erfassen. Wechsel von Testrelease A auf B abbrechen, A prüfen, dann atomar auf B und zurück wechseln. Anonymen Abruf und Testsitzung vergleichen. Sicherung separat wiederherstellen. Keine produktiven Schreibwerkzeuge.
- [ ] Prüfweg und Befunde unten dokumentieren. Folgeaufgaben in FINDINGS.md zuordnen.

## Abnahme

Der integrierte Questoria-Endpunkt liefert autorisierten Autoren die unterstützten Formate. Spielerrechte reichen dafür nicht aus. Testdaten und freigegebene Inhalte bleiben getrennt. Fehlt ein isoliertes Strato-Ziel, die Integration lokal abschließen und die ausstehende Fernabnahme benennen. Keine Zugangsdaten protokollieren.

## Report-Back
