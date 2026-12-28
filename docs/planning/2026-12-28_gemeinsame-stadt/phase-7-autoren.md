# Phase 7: Autorenwerkzeuge und Leitfäden

## Kontext

Lesen: README, `backend/src/Mcp/{AgentGuide,AuthorTools,DocumentTools}.php`, `backend/src/Migrations/sql/047_agent_guides.sql`, `049_city_expansion_guide.sql`, `features/development/`, `data/_authoring/README.md`, `CLIENTS.md`.

## Abnahmekriterien

- Ein neues Release jeder Welt wird nur mit `base`, genau einem legendären Gebäude und je Kapitel genau einer weiteren Stufe angenommen; vorhandene aktive Releases bleiben spielbar. Welten ohne Kapitel dürfen den Grundbau allein führen.
- Der Stadt-Leitfaden beschreibt Beitrag einer Welt (Viertel, Boden, Rohstoffe, Ruinen, Gebäude, legendäres Gebäude, Bereiche), Koordinaten (nur positiv, relativ zur Welt) und dass gekaufte oder bebaute Flächen beim Spieler nie überschrieben werden.
- Ein lesendes MCP-Werkzeug nennt je zugänglicher Welt Viertel, Rohstoffe, Gebäude und legendäres Gebäude ihres aktiven Releases.
- Die Entwicklungsseite hat einen Reiter „Stadt“ mit derselben Übersicht aus den Daten, die der Browser ohnehin lädt; kein neuer REST-Endpunkt.

## Checkliste

- [ ] Prüfung in `ProgressionValidator.php` (nur beim Veröffentlichen neuer Releases).
- [ ] Leitfaden als neue Migration (nächste freie Nummer; Nummern anderer Pläne in `docs/planning/` prüfen).
- [ ] MCP-Werkzeug samt Rechten nach `Scopes`, `data/_authoring/README.md` und `CLIENTS.md` nachziehen.
- [ ] Reiter „Stadt“ in `features/development/`.

## Report-Back
