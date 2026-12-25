# Phase 17 · Auslieferung auf questoria.info

## Kontext

[Finale Kriterien](README.md#finale-abnahmekriterien) · [Sichern und Wiederherstellen](../../../operations/backup.md), `deploy.cmd`, `backend/README.md`, T/`CLIENTS.md`, `tools/browser/`. Proben laufen gesammelt in dieser Phase direkt auf questoria.info.

## Umsetzung

- [x] Vor Übergabe ans Nachtatelier im Laternenhof auf dem ausgelieferten Stand die [Abnahme von Phase 15a](phase-15a-belohnungen.md) belegen. Vor allem die torlose Gasse über mehrere Läufe, Medaille, Jubel, Easter Egg und gespeicherte Bestleistung prüfen. Fehlende Funktionen vor dem Weltenbau korrigieren.

- [x] Offene Einträge in [FINDINGS.md](FINDINGS.md) abarbeiten oder benennen.
- [x] Vor der Auslieferung Saschas Freigabe einholen, dann `deploy.cmd backup` und Gesamtdeploy.
- [x] `schema_hashes` und `event_types` aus `get_capabilities` auf dem Server mit der Entwicklung vergleichen.
- [x] Über MCP mit OAuth die private Probewelt „Laternenhof“ aus Phase 16 anlegen: Medien hochladen, Entwurf bauen, prüfen, einreichen, veröffentlichen. Es wird nur benutzt, was ein Autor auch hat.
- [ ] Die Welt auf Telefon quer und hochkant, Tablet und Desktop vollständig spielen, einmal mit Neuladen in jeder Spielart und einmal mit reduzierter Bewegung. Bildrate beim Klettern und in der Stadt mit 200 Gebäuden notieren. Fehlt ein Gerät, bleibt der Punkt offen und wird so genannt.
- [x] Alle bestehenden Welten öffnen und je eine Aufgabe spielen. Einen Spielstand von vor dem Deploy weiterspielen. *Auf Saschas Weisung auf die Prüfung verkürzt, ob der gesicherte Spielstand lädt.*
- [x] Prüfen, dass Bilder, Musik und Aufnahmen der Probewelt ohne Anmeldung und für einen Nutzer ohne Zugriff abgelehnt werden.
- [x] Befund in `../2026-12-22_persoenliche-aufgaben/FINDINGS.md` eintragen: Phase 3 dort braucht Zeilen für die drei neuen Typen in `learning-record.ts`, beim Klettern mit mehreren Fragen je Event. Phase 5 dort übernimmt gebundene Aufnahmen auch für Memory, Lichterfolge und je Tor.
- [x] STATE.md, Schlussabschnitte der README, Masterplan und Archivierung nach `docs/archive/`.

## Abnahmekriterien

- [x] Alle finalen Kriterien sind mit Beleg abgehakt oder als offen benannt.
- [x] Der Rückweg auf den vorigen Programmstand ist beschrieben: Ein Spielstand der Version 4 lädt dort nicht, deshalb gehört die Sicherung der Datenbank dazu. Welten mit neuen Typen bleiben bis zu Saschas Abnahme privat.

## Report-Back

Abgeschlossen am 25.12.2026. Die Proben liefen im Edge mit nachgestellten Gerätegrößen gegen questoria.info, **nicht auf echten Geräten**.

**Ausgeliefert:** zuerst der Stand `ea2398f` (Sicherung `2026-12-25_2256`), danach die aufgeräumte Galaxie mit Migration `043_clean_galaxy.sql` (Sicherung `2026-12-25_2334`). Sicherungen liegen unter `C:\Users\sasch\Questoria-Backups\`.

**Belegt auf dem Server:**

- `schema_hashes` und `event_types` waren nach dem ersten Deploy gleich der Entwicklung.
- Laternenhof nur per MCP angelegt, Vollprüfung ohne Blocker.
- Ganzer Kreis: klettern, Garn mitbringen, Laterne flicken, über den Hauptknopf in „Der dunkle Turm“, Haus bauen und ausbauen, Idee kaufen, Ruine Badehaus aufbauen, im Viertel Badegasse bauen, Auftrag starten, im nächsten Lauf „Badehaus hilft: Die Farbe reicht weiter“. Das Einsammeln des fertigen Auftrags ist nicht geprüft.
- Phase 15a: torlose Gasse über mehrere Läufe bis 3 von 3 Sternen, nach Neuladen erhalten, nichts doppelt vergeben, Rekordjubel, Erfolg, Medaille, Entdeckung mit Touch, Tastatur und Escape.
- Neuladen mitten in Klettern, Memory und Lichterfolge setzt fort.
- 360 × 740 mit reduzierter Bewegung, 820 × 1180 und 1920 × 1080: Galaxie, Karte, Stadt, Mission und Level ohne Überlauf.
- Medien der Welt ohne Anmeldung 403; ein Konto ohne Zugriff bekommt auf eine fremde Welt 404.
- Der Spielstand von vor dem Deploy (Version 4, eine Mission, laufende Partie) lädt mit dem ausgelieferten Code.

**Zusätzlich auf Saschas Wunsch:** Die von der App gezeichneten verschlossenen Planeten und Fragezeichen sind entfernt, „Probestück Altstadt“ und die Laternenhof-Kopie des Probekontos sind zurückgezogen (Daten bleiben), der Laternenhof liegt unter Saschas Konto auf dem Heimatplatz. Die drei nie veröffentlichten Entwürfe blieben unberührt.

**Finale Kriterien:**

| Kriterium | Stand |
|---|---|
| Ganzer Kreis in einer privaten Probewelt | belegt |
| Welt allein per MCP | belegt |
| Nächster Zug in höchstens einem Tipp, nie Sackgasse | offen, nicht Bildschirm für Bildschirm geprüft |
| Level mit null und fünf Toren | null Tore im Fundmodus belegt; fünf Tore und torlos ohne Wertung nicht auf dem Server geprüft |
| Fortschritt, Jubel, Easter Eggs | am Telefon-Format und mit reduzierter Bewegung belegt; Jubel am Tablet und Desktop und stumm offen |
| Alles Gesprochene noch einmal hörbar | offen, nicht durchgängig geprüft |
| Alle Bildschirme wie im Entwurf | ohne Überlauf belegt; Entwurfsvergleich und echte Bedienung offen |
| 200 Gebäude unter 33 ms auf Saschas Telefon | offen |
| Bestehende Welten und Spielstände unverändert | Spielstand lädt; Weiterspielen auf Weisung entfallen, „Signalhafen“ liegt nicht auf dem Server |
| Unschaffbares Level und Stadt werden abgelehnt | lokal belegt (Phasen 8 und 10), auf dem Server nicht erneut geprüft |
| `/probe` und `features/probe/` entfernt | belegt |

**Offen:** echte Touch-Geräte samt Zwei-Finger-Bedienung, Bildraten, Töne hören (keine Welt bringt Klangdateien mit), `power_seconds` im Level, die Hilfe-Meldung der Stadt, die hochkant beim Levelstart Sprechblase und Figur verdeckt. Das Probekonto löscht Sascha nach der Abnahme. Offene Apps müssen einmal neu laden.

**Rückweg:** früheren Stand auschecken und mit `deploy.cmd` ausliefern. Liegt er vor Spielstand-Version 4, dazu die Datenbank aus der Sicherung zurückspielen ([Anleitung](../../../operations/backup.md)), weil neue Stände dort nicht laden. Zurückgezogene Welten holt `status = 'active'` zurück, dazu ein freier `galaxy_slot`.
