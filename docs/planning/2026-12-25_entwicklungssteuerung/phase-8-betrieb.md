# Phase 8 · Auslieferung und erster echter Durchlauf

## Kontext

[Finale Kriterien](README.md#finale-abnahmekriterien) · [Sichern und Wiederherstellen](../../operations/backup.md), `deploy.cmd`, `backend/README.md`, T/CLIENTS.md, `tools/worker/README.md`. Proben laufen gesammelt hier direkt auf questoria.info. `backend/.env` zeigt auf die Produktivdatenbank; Prüfskripte laden sie nie.

## Umsetzung

- [ ] Offene Einträge in [FINDINGS.md](FINDINGS.md) abarbeiten oder benennen.
- [ ] Vor der Auslieferung Saschas Freigabe einholen, dann `deploy.cmd backup` und Gesamtdeploy.
- [ ] Nach dem ersten Aufruf prüfen: Migrationen angewendet, bestehendes Konto ist Autor und Betreiber, vorhandene Aufträge lesbar.
- [ ] Verbindungen in Claude Code, claude.ai und ChatGPT neu verbinden und die neuen Rechte erteilen. `get_identity` je Verbindung prüfen.
- [ ] Alle finalen Kriterien mit Probekonten belegen. Sascha führt die Schritte am Telefon selbst aus. Einen Bildauftrag über den Worker laufen lassen. Probekonten und Probevorschläge danach entfernen.
- [ ] Am nächsten Tag prüfen, dass die Verbindungen noch stehen. Ist das in der Sitzung nicht möglich, bleibt der Punkt offen und wird so genannt.
- [ ] Das [RC-Rennspiel-Konzept](../2026-12-25_rc-rennspiel-konzept.md) per MCP als Spielkonzept anlegen und als ersten echten Vorschlag einreichen.
- [ ] STATE.md, Schlussabschnitte der README, Masterplan § 9 und Archivierung nach `docs/archive/`. Nächster aktiver Plan ist das [Nachtatelier](../2026-12-22_nachtatelier-kapitel-1/README.md).

## Abnahmekriterien

- [ ] Alle finalen Kriterien sind mit Beleg abgehakt oder als offen benannt.
- [ ] Der Rückweg ist beschrieben: Nach der Migration passen alter Programmstand und neue Rollenwerte nicht zusammen, deshalb gehört die Sicherung der Datenbank dazu.

## Report-Back
