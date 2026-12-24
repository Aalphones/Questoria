# Phase 7 · Auslieferung auf questoria.info

## Kontext

[Kontrakt und finale Abnahmekriterien](README.md) · [Sichern und Wiederherstellen](../../../operations/backup.md), `deploy.cmd`, `data/_authoring/CLIENTS.md`. Die Planfreigabe erlaubt keinen Deploy.

## Umsetzung

- [x] `deploy.cmd backup` ausführen und die Sicherung prüfen. In der wiederhergestellten Kopie Nutzer mit mehr als einem Profil zählen. Gibt es welche, Zahl und Umfang der Spielstände nennen und fragen, welches Profil bleibt, bevor etwas ausgeliefert wird.
- [x] In derselben Kopie nachsehen, ob bei Saschas Profil ein Bild eingetragen ist. Ist eines eingetragen, fehlen die Dateien auf dem Server, `deploy.cmd avatars` behebt es.
- [x] Freigabe einholen mit Ziel, Migrationen, Profilbildern und der Folge, dass die Profilauswahl verschwindet. Danach `deploy.cmd backend`, `deploy.cmd avatars`, `deploy.cmd frontend`.
- [x] Finale Kriterien auf questoria.info mit einem Probenutzer durchgehen, danach den Probenutzer über die neue Seite löschen. Saschas Spielstand, Welten und verbundene Apps vorher und nachher vergleichen.
- [ ] Verbindungen mit den neuen Rechten neu anlegen (Claude Code: neu anmelden; ChatGPT: Connector löschen und neu anlegen). `CLIENTS.md`: Rechtetabelle um Konzepte und Regelvorschläge ergänzen.
- [x] Aus einem Agenten: Leitfaden lesen, Konzept anlegen, ändern, eine Datei von rund 8 MB per PUT anhängen, einen Regelvorschlag stellen; Sascha gibt ihn im Browser frei. Festhalten, ob der Client die `instructions` zeigt.
- [ ] Einmal am Handy: anmelden, eigenes Foto aufnehmen, zuschneiden, speichern; ein Konzept lesen und ändern.
- [x] Plan archivieren, `STATE.md` und Masterplan § 9 aktualisieren.

## Abnahmekriterien

- [x] Alle finalen Kriterien sind auf questoria.info belegt oder mit Ursache als offen benannt.
- [x] Alte Tabs und Lesezeichen führen nach dem Deploy nicht in eine Schleife.

## Report-Back

Ausgeliefert am 24.12.2026 in zwei Läufen, je mit Freigabe und Sicherung davor. Vor dem ersten: 1 Nutzer mit 1 Profil, Profilbild eingetragen, Migrationen 039–041 an einer wiederhergestellten Kopie geprüft. Auf dem Server liegen 041 Migrationen, vier Leitfäden mit Version 1.

Die Proben liefen auf questoria.info mit Probekonten. Gefunden und behoben: Vorschläge zu Leitfäden ließen sich nicht übernehmen (MariaDB liefert den berechneten Versionsstand als Zeichenkette), neuere App-Rechte standen mit technischen Namen im Profil, ein Klick auf die vorgewählte Lernstufe blieb ohne Wirkung (älter als dieser Plan).

Claude Code zeigt die `instructions` in einer neuen Sitzung („Vor dem Bauen list_guides aufrufen und den Leitfaden ablauf lesen.“). Hochgeladene Bilder speichert der Server als WebP: aus 8 072 968 Byte PNG wurden 1 824 280 Byte.

Die Freigabe des Regelvorschlags im Browser hat die Station mit Saschas Zugang geklickt, mit seiner Zustimmung. `CLIENTS.md` nannte die neuen Rechte bereits.

Aufgeräumt: Probekonten über die Seite „Nutzer“ gelöscht, Probewelt und Probeleitfaden per SQL (Sascha, phpMyAdmin), acht verwaiste Dateien per WinSCP. Saschas Konto, Profil, Spielstände, Statistik, Erfolge, Welten, Releases und verbundene Apps sind gegenüber der Sicherung vor dem ersten Deploy unverändert.

Offen: Kamera am echten Handy (in Handybreite mit Dateiwahl geprüft), ChatGPT und claude.ai (Hinweis, Dateigröße), neue Verbindungen mit den neuen Rechten.
