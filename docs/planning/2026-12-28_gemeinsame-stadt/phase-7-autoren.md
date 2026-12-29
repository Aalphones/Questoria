# Phase 7: Autorenwerkzeuge und Leitfäden

## Kontext

Lesen: README, `backend/src/Mcp/{AgentGuide,AuthorTools,DocumentTools}.php`, `backend/src/Migrations/sql/047_agent_guides.sql`, `049_city_expansion_guide.sql`, `features/development/`, `data/_authoring/README.md`, `CLIENTS.md`.

## Abnahmekriterien

- Ein neues Release jeder Welt wird nur mit `base`, genau einem legendären Gebäude und je Kapitel genau einer weiteren Stufe angenommen; vorhandene aktive Releases bleiben spielbar. Welten ohne Kapitel dürfen den Grundbau allein führen.
- Der Stadt-Leitfaden beschreibt Beitrag einer Welt (Viertel, Boden, Rohstoffe, Ruinen, Gebäude, legendäres Gebäude, Bereiche), Koordinaten (nur positiv, relativ zur Welt) und dass gekaufte oder bebaute Flächen beim Spieler nie überschrieben werden.
- Ein lesendes MCP-Werkzeug nennt je zugänglicher Welt Viertel, Rohstoffe, Gebäude und legendäres Gebäude ihres aktiven Releases.
- Die Entwicklungsseite hat einen Reiter „Stadt“ mit derselben Übersicht aus den Daten, die der Browser ohnehin lädt; kein neuer REST-Endpunkt.

## Checkliste

- [x] Prüfung in `ProgressionValidator.php` (nur beim Veröffentlichen neuer Releases).
- [x] Leitfaden als neue Migration (nächste freie Nummer; Nummern anderer Pläne in `docs/planning/` prüfen).
- [x] MCP-Werkzeug samt Rechten nach `Scopes`, `data/_authoring/README.md` und `CLIENTS.md` nachziehen.
- [x] Reiter „Stadt“ in `features/development/`.

## Report-Back

Umgesetzt am 29.12.2026, nicht ausgeliefert, Reiter „Stadt“ am Bildschirm ungeprüft. Neue Releases prüft `ProgressionValidator::release` beim Einreichen und Veröffentlichen (`missing_city`, `missing_legendary`, `legendary_chapter`), `validate_draft(level="full")` warnt vorab, Zurückrollen bleibt frei. Eine Stufe zählt für ein Kapitel nur mit dessen letzter Hauptmission in `requires` („Kapitel vollständig abgeschlossen“). Leitfäden `stadtausbau` und `ablauf`: Migration 050. MCP: `get_city_overview` mit `content:read`. Prüfkette grün, die Release-Prüfung an fünf Beispielfällen geprobt, Migration nicht gegen eine Datenbank gelaufen.

Folgen: Keine vorhandene Welt kann ein neues Release veröffentlichen, bis sie Stadt und legendäres Gebäude hat (Laternenhof: Phase 8). Die Probeskripte unter `tools/m2/probes/` und `tools/m3/flow.php` veröffentlichen Testwelten ohne legendäres Gebäude und scheitern jetzt daran.
