# 5 · Hosting und Autorenverbindung prüfen

## Kontext

[Gemeinsamer Vertrag](README.md) und ADR 002, 003, 005, 008, deploy.cmd, tools/m0/hosting/ und tools/m0/mcp/ (neu)

## Arbeitsschritte

- [ ] Nur vorhandene Infrastruktur ohne Zusatzkosten nutzen. Im getrennten Testbereich PHP-Schreibrechte außerhalb des Webroots, Bildgrößen und Uploadlimit messen. Wechsel von Testrelease A auf B abbrechen, A prüfen, dann atomar auf B und zurück wechseln. Anonymen Abruf und Testsitzung vergleichen. Sicherung separat wiederherstellen.
- [ ] MCP lokal per stdio und entfernt authentifiziert auf verfügbare Funktionen prüfen. Für Codex, Claude und ChatGPT Verbindung und Übergabe eines neutralen Bildes direkt oder per separatem Upload mit Prüfsumme dokumentieren. Keine produktiven Schreibwerkzeuge.
- [ ] Prüfweg und Befunde unten dokumentieren. Folgeaufgaben in FINDINGS.md zuordnen.

## Abnahme

Host und dauerhaften Speicher anhand von Messwerten, Zugriffsschutz und Rückweg bewerten. Ohne isoliertes Ziel nur lokal prüfen und Fernfreigabe offenlassen. Keine Zugangsdaten protokollieren.

## Report-Back
