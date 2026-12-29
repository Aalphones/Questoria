# Phase 4 · Ergebnisse per MCP lesen

## Kontext

[Kontrakt](README.md) (Rechte, Werkzeuge) · B/Mcp/{AuthorTools,Tool,ToolResult,Schema}.php, B/Auth/Scopes.php, B/OAuth/Consent.php, B/Authoring/{Access,Moderation}.php (Muster Betreiberprüfung), B/Authoring/DraftReader.php (`page` für Cursor), T/CLIENTS.md, `backend/resources/`.

`AuthorTools` ist groß. Die neuen Werkzeuge kommen in eine eigene Klasse `B/Mcp/LearningTools.php` mit derselben Schnittstelle `tools()` und werden dort registriert, wo `AuthorTools::tools()` eingebunden ist.

## Umsetzung

- [x] `Scopes` bietet `learning:read` und `learning:write` über `ALL` und die lokale Liste an. Die bestehende OAuth-Zustimmung erteilt die angebotenen Lernrechte gemeinsam mit den übrigen Rechten. Rechtetexte stehen in Zustimmung und Kontoverwaltung. Die Summe aller Rechte passt in `VARCHAR(512)`.
- [x] `Access::learner(int $profile, bool $write = false): array` verlangt das passende Recht und liefert `id` und `user_id` für das eigene Profil oder als Betreiber, sonst `not_found`. Die folgenden Phasen verwenden dieselbe Prüfung.
- [x] `list_learners` zeigt Autoren das eigene Profil, Betreibern alle Profile, jeweils 50 je Seite.
- [x] `get_learning_results` mit `view: summary` liefert je Lernziel Titel, Antwortzahl, Anteil richtiger Erstversuche, Mittelwert der Zusatzversuche, Median der Dauer, Zeitpunkt der letzten Antwort und die letzten fünf Ergebnisse als Wahrheitswerte. Antworten ohne Lernziel werden je Welt und Mission zusammengefasst. Je Mission stehen die Zahl begonnener und beendeter Läufe sowie der letzte protokollierte bewertete Schritt offener Läufe bereit.
- [x] `view: items` liefert einzelne Ergebnisse, neueste zuerst, 50 je Seite, mit `pool_id` und `entry_id` unter `entries` sowie `mode` und `audio_failed`.
- [x] `list_learning_objectives` und `save_learning_objective` verwenden das ID-Muster `^[a-z0-9_]{3,80}$`. Konten mit Schreibrecht legen neue Lernziele an. Ändern dürfen sie Ersteller und Betreiber, mitgelieferte Lernziele ausschließlich der Betreiber.
- [x] Migration 052 ergänzt `lernaufgaben` im bestehenden Leitfaden-Speicher. Er beschreibt Auswertung mehrerer Antworten, Entwurf und Prüfung per `dry_run`, Medien, Speicherung, Aufgabenmix, Weltstil, kurze Fragen, Datenschutz und den Umgang mit gespeicherten Fremdeingaben.
- [x] `list_learners` und `get_learning_results` verweisen auf `get_guide`. T/CLIENTS.md beschreibt Rechte und den Beispielauftrag.

## Abnahmekriterien

- [x] Drei Konten wie in ADR-028. B sieht das eigene Profil und erhält für A `not_found`. Der Betreiber sieht alle. Ohne `learning:read` ist das Werkzeug verborgen und ein direkter Aufruf wird abgelehnt.
- [x] Die Zusammenfassung für 20 Antworten stimmt mit der Handrechnung überein.
- [x] Die geprüften Antworten enthalten keine Felder `display_name`, `username` oder `email`. PHP-Lint mit dem im Composer-Lock festgelegten Werkzeug ist grün.

## Report-Back

Fertig am 29.12.2026. Lokal über die MCP-Registry mit drei Konten und der Wegwerf-MySQL geprüft, einschließlich Lernzielschreibrechten, Pagination und der Migration. Alle OAuth-Rechte zusammen belegen 437 von 512 Zeichen. Typecheck, Frontend-Lint und Build erfolgreich. Der Build meldet Warnungen zu bestehenden SCSS-Budgets.

Beim Klettern steht die Dauer gesondert für das ganze Level. Für dessen Median zählt jedes gespielte Level je Lernziel einmal. Die Zusammenfassung zählt Läufe nach Startzeit und Antworten nach Antwortzeit. Ohne neue OAuth-Zustimmung behalten bestehende Verbindungen ihre bisherigen Rechte. Auslieferung und OAuth-Lauf aus einem externen Client folgen in Phase 10.
