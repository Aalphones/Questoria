# Phase 4 · Auslieferung auf questoria.info

## Kontext

[Kontrakt und finale Abnahmekriterien](README.md) · [Sichern und Wiederherstellen](../../operations/backup.md), `deploy.cmd`. Die Planfreigabe erlaubt keinen Deploy.

## Umsetzung

- [ ] `deploy.cmd backup` ausführen und die Sicherung prüfen. In der wiederhergestellten Kopie Nutzer mit mehr als einem Profil zählen. Gibt es welche, Zahl und Umfang der Spielstände nennen und fragen, welches Profil bleibt, bevor etwas ausgeliefert wird.
- [ ] In derselben Kopie nachsehen, ob bei Saschas Profil ein Bild eingetragen ist. Ist eines eingetragen, fehlen die Dateien auf dem Server, `deploy.cmd avatars` behebt es.
- [ ] Freigabe einholen mit Ziel, Migration, Profilbildern und der Folge, dass die Profilauswahl verschwindet. Danach `deploy.cmd backend`, `deploy.cmd avatars`, `deploy.cmd frontend`.
- [ ] Finale Kriterien auf questoria.info mit einem Probenutzer durchgehen, danach den Probenutzer über die neue Seite löschen. Saschas Spielstand, Welten und verbundene Apps vorher und nachher vergleichen.
- [ ] Einmal am Handy: anmelden, eigenes Foto aufnehmen, zuschneiden, speichern.
- [ ] Plan archivieren, `STATE.md` und Masterplan § 9 aktualisieren.

## Abnahmekriterien

- [ ] Alle finalen Kriterien sind auf questoria.info belegt oder mit Ursache als offen benannt.
- [ ] Alte Tabs und Lesezeichen führen nach dem Deploy nicht in eine Schleife.

## Report-Back
