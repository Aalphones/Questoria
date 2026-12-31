# ADR-056 · Lernen als eigene Ausbaulinie

**Angenommen am 25.12.2026.** Ergänzt [ADR-026](026-produktmodell-creator-plattform.md).

## Kontext

Das [MCP-First-Konzept](../planning/2026-12-25_mcp-first-konzept.md) beschreibt eine adaptive Lernplattform mit Lernprofilen und anpassender Schwierigkeit.

## Entscheidung

Questoria bleibt eine allgemeine Spiele- und Creator-Plattform. Lernprofile, Lernziele und angepasste Schwierigkeit werden eine große eigene Ausbaulinie, die eine Welt nutzen kann und nicht muss. Spiele ohne Lernziel sind gleichwertig. Die Auswahl und Anpassung der Aufgaben rechnet der Browser; das Backend speichert Regeln und Ergebnisse ([ADR-004](004-event-engine.md)).

## Konsequenzen

- Reihenfolge: zuerst [persönliche Aufgaben](../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md) als Grundlage (Lernziele, Ergebnisse je Profil, eigene Aufgabensätze), danach Lernprofile und Anpassung.
- Eine Elternrolle entsteht erst, wenn jemand außer dem Betreiber ein Kind betreut.
