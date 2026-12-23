# Phase 7 · Auslieferung auf questoria.info

## Kontext

[Kontrakt und finale Abnahmekriterien](README.md) · [Sichern und Wiederherstellen](../../operations/backup.md), `deploy.cmd`, `data/_authoring/CLIENTS.md`. Die Planfreigabe erlaubt keinen Deploy.

## Umsetzung

- [ ] `deploy.cmd backup` ausführen und die Sicherung prüfen. In der wiederhergestellten Kopie Nutzer mit mehr als einem Profil zählen. Gibt es welche, Zahl und Umfang der Spielstände nennen und fragen, welches Profil bleibt, bevor etwas ausgeliefert wird.
- [ ] In derselben Kopie nachsehen, ob bei Saschas Profil ein Bild eingetragen ist. Ist eines eingetragen, fehlen die Dateien auf dem Server, `deploy.cmd avatars` behebt es.
- [ ] Freigabe einholen mit Ziel, Migrationen, Profilbildern und der Folge, dass die Profilauswahl verschwindet. Danach `deploy.cmd backend`, `deploy.cmd avatars`, `deploy.cmd frontend`.
- [ ] Finale Kriterien auf questoria.info mit einem Probenutzer durchgehen, danach den Probenutzer über die neue Seite löschen. Saschas Spielstand, Welten und verbundene Apps vorher und nachher vergleichen.
- [ ] Verbindungen mit den neuen Rechten neu anlegen (Claude Code: neu anmelden; ChatGPT: Connector löschen und neu anlegen). `CLIENTS.md`: Rechtetabelle um Konzepte und Regelvorschläge ergänzen.
- [ ] Aus einem Agenten: Leitfaden lesen, Konzept anlegen, ändern, eine Datei von rund 8 MB per PUT anhängen, einen Regelvorschlag stellen; Sascha gibt ihn im Browser frei. Festhalten, ob der Client die `instructions` zeigt.
- [ ] Einmal am Handy: anmelden, eigenes Foto aufnehmen, zuschneiden, speichern; ein Konzept lesen und ändern.
- [ ] Plan archivieren, `STATE.md` und Masterplan § 9 aktualisieren.

## Abnahmekriterien

- [ ] Alle finalen Kriterien sind auf questoria.info belegt oder mit Ursache als offen benannt.
- [ ] Alte Tabs und Lesezeichen führen nach dem Deploy nicht in eine Schleife.

## Report-Back
