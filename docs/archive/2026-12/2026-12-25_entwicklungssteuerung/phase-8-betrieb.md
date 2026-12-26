# Phase 8 · Auslieferung und erster echter Durchlauf

## Kontext

[Finale Kriterien](README.md#finale-abnahmekriterien) · [Sichern und Wiederherstellen](../../../operations/backup.md), `deploy.cmd`, `backend/README.md`, T/CLIENTS.md, `tools/worker/README.md`. Proben laufen gesammelt hier direkt auf questoria.info. `backend/.env` zeigt auf die Produktivdatenbank; Prüfskripte laden sie nie.

## Umsetzung

- [x] Offene Einträge in [FINDINGS.md](FINDINGS.md) abarbeiten oder benennen.
- [x] Vor der Auslieferung Saschas Freigabe einholen, dann `deploy.cmd backup` und Gesamtdeploy.
- [x] Nach dem ersten Aufruf prüfen: Migrationen angewendet, bestehendes Konto ist Autor und Betreiber, vorhandene Aufträge lesbar.
- [x] Verbindungen in Claude Code, claude.ai und ChatGPT neu verbinden und die neuen Rechte erteilen. `get_identity` je Verbindung prüfen.
- [ ] Alle finalen Kriterien mit Probekonten belegen. Sascha führt die Schritte am Telefon selbst aus. Einen Bildauftrag über den Worker laufen lassen. Probekonten und Probevorschläge danach entfernen.
- [ ] Am nächsten Tag prüfen, dass die Verbindungen noch stehen. Ist das in der Sitzung nicht möglich, bleibt der Punkt offen und wird so genannt.
- [ ] Das [RC-Rennspiel-Konzept](../../../planning/2026-12-25_rc-rennspiel-konzept.md) per MCP als Spielkonzept anlegen und als ersten echten Vorschlag einreichen.
- [x] STATE.md, Schlussabschnitte der README, Masterplan § 9 und Archivierung nach `docs/archive/`. Nächster aktiver Plan ist das [Nachtatelier](../../../planning/2026-12-22_nachtatelier-kapitel-1/README.md).

## Abnahmekriterien

- [x] Alle finalen Kriterien sind mit Beleg abgehakt oder als offen benannt.
- [x] Der Rückweg ist beschrieben: Nach der Migration passen alter Programmstand und neue Rollenwerte nicht zusammen, deshalb gehört die Sicherung der Datenbank dazu.

## Report-Back

Ausgeliefert am 26.12.2026 (Codestand `fef8746`). Die Migrationen 044–047 liefen vorher an einer Kopie der Serverdaten auf MariaDB 10.6 durch, dazu 300 Proben und 20 Runden gleichzeitiger Token-Erneuerung. Auf dem Server: Migrationen eingetragen, Spielstände, Welten und Releases gegenüber der Sicherung unverändert.

Auf questoria.info belegt: Ein Autor sieht nur den eigenen Vorschlag und kann weder annehmen noch eine fremde Welt freigeben (Probekonto). Ein Bildauftrag lief über den unveränderten Worker mit seiner alten Verbindung.

**Verbindungen (26.12.2026):** ChatGPT und claude.ai im Browser neu verbunden, beide mit 26 von 26 Rechten. Claude über die claude.ai-Verbindung belegt (`get_identity`: Betreiber); ChatGPT hat danach ein Konzept angelegt, eingereicht und angenommen (der Server zeigt auch für diese Verbindung 26 Rechte). Die lokalen Einträge in Claude Code und Codex sind auf Saschas Wunsch entfernt, Claude Code erreicht Questoria jetzt über `claude.ai Questoria`.

**Rückweg:** Datenbank aus `Questoria-Backups\2026-12-26_0222` einspielen ([Ablauf](../../../operations/backup.md#wiederherstellen-auf-dem-server); die spätere Sicherung `_0918` ist schon migriert) und den Codestand `7bbc5e9^` ausliefern. Beides gehört zusammen, der alte Code kennt die neuen Rollenwerte nicht. Was nach der Sicherung gespeichert wurde, geht dabei verloren.

**Aufgeräumt:** Probekonzept und Verbindung des Probekontos entfernt, das eigens angelegte Konto `probe-phase8` wieder gelöscht, „peyton“ und das Probekonto „test“ stehen auf Spieler. Stehen bleiben das Konzept „Probe Durchlauf“ mit offenem Planauftrag und der unveröffentlichte Entwurf `e7748fc8…` am Laternenhof.

**Worker:** Sascha hat die alten Verbindungen am 26.12.2026 im Browser getrennt, auch die des Desktop-Workers. Er ist am selben Tag neu angemeldet, mit nur `content:read`, `assets:write` und `jobs:work`.
