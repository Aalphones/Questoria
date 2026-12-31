# Phase 10 · Auslieferung und Lauf aus Claude und ChatGPT

## Kontext

[Kontrakt und finale Abnahmekriterien](README.md) · [Sichern und Wiederherstellen](../../../operations/backup.md), `deploy.cmd`, T/CLIENTS.md, `tools/worker/README.md`. Ziel questoria.info. Die Planfreigabe erlaubt keinen Deploy und keine Veröffentlichung.

## Umsetzung

- [ ] Die Freigabe für questoria.info und die private Beispielwelt gilt bereits. Änderungen seit dem letzten Deploy samt Migrationen prüfen und Backend vor Frontend ohne Sicherung ausliefern. Aufgabensatz-Werkzeuge und Datenbankzugriff am Ziel prüfen.
- [ ] Claude Code und ChatGPT einmal neu verbinden, `learning:read`, `learning:write` und `assets:write` erteilen, Claude Code zusätzlich `jobs:work`. Den Worker mit dem Betreiberkonto starten.
- [ ] Beispielwelt über MCP privat veröffentlichen und eine Mission mit einem Probeprofil spielen.
- [ ] Aus Claude: Ergebnisse lesen, neuen Satz mit Bild und Aufnahme einstellen, spielen. Danach dasselbe aus ChatGPT im Chat, dort mit einem Profil eines zweiten Kontos über das Betreiberkonto.
- [ ] Den ChatGPT-Ablauf einmal vollständig in der Handy-App ausführen: Ergebnisse lesen, Satz mit einem Bildauftrag speichern. Der Rechner erledigt den Auftrag, danach wird der Satz von selbst aktiv. Zusätzlich einen Auftrag mit Referenzbild von Claude Code übernehmen und abliefern lassen, der Worker lässt solche liegen. Geht es in der App nicht, dasselbe im Handy-Browser und in der Claude-App prüfen und den funktionierenden Weg in T/CLIENTS.md nennen.
- [ ] Am Folgetag beide Verbindungen ohne neue Anmeldung benutzen.
- [ ] Geplanter Lauf: je einen Zeitplan in Claude und in ChatGPT anlegen, der die Ergebnisse liest und einen Satz mit `dry_run` prüft, danach einen, der speichert. Festhalten, ob eine Bestätigung verlangt wird. T/CLIENTS.md um das Ergebnis und den passenden Beispielauftrag ergänzen.
- [ ] Dauer von `save_task_set` mit 100 Einträgen auf dem Server messen. Über 5 Sekunden die Stichprobe für Aufgabensätze verkleinern und erneut messen.
- [ ] Probedaten nach Freigabe entfernen. Plan archivieren, `STATE.md` und Masterplan § 9 aktualisieren.

## Abnahmekriterien

- [ ] Alle finalen Kriterien sind auf questoria.info belegt oder mit Ursache als offen benannt. Für den ChatGPT-Zeitplan zählt auch ein belegtes „geht nicht“ samt Ersatzweg.
- [ ] Bestehende Welten, Spielstände und Verbindungen funktionieren nach dem Deploy.

## Report-Back
