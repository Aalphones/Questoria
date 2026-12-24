# Phase 17 · Sicherung, Auslieferung und Live-Abnahme

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · [Sicherung und Wiederherstellung](../../../operations/backup.md), docs/operations/m3.md aus Phase 16, deploy.cmd, T/CLIENTS.md, backend/README.md. Ziel questoria.info. Keine Freigabe aus der Planung ableiten.

## Umsetzung

- [x] Lokale Abnahme und offenen Stand prüfen. Exakte Version, Ziel, betroffene Profile, Migrationsbedarf, geplante MCP-Schreibvorgänge und Sichtbarkeit nennen. Freigabe für Betrieb einholen. Unmittelbar vor Änderung deploy.cmd backup ausführen, Datenbank und storage gemeinsam auf Vollständigkeit und Lesbarkeit prüfen. Aktuellen Programmstand und beide Kataloge für Rückweg sichern. Bei unklarer Sicherung stoppen.
- [x] deploy.cmd backend vor deploy.cmd frontend ausführen. Nach Backend die Kompatibilität zum alten Client, beide Schemaressourcen, Login, Rechte und Altwelten prüfen. Erst dann Frontend aktualisieren. Während Mischbetrieb keine v2-Community-Welt aktivieren. Bei Fehler keine weiteren Freigaben. Vor erster v3-Speicherung altes Programm nur mit kompatiblen Daten zurücksetzen. Danach Schreibzugriffe organisatorisch unterbrechen, jüngste Stände sichern und kompatible Korrektur priorisieren. Wiederherstellung nur mit konkreter Freigabe und Bilanz zwischenzeitlicher Änderungen.
- [x] Nur mit separat bestätigter Sichtbarkeit und dedizierten Profilen neue, eindeutig markierte Probewelten über MCP anlegen. Erzeugte IDs, Besitzer, Medien, Revisionen und Freigaben ohne Zugangsdaten protokollieren. Private Vorschau und Zugriffsschutz vor Freischaltung prüfen. Beide Basiswelten, die dynamischen Beispiele, den Beitrag mit Owner-Freigabe, Medienwechsel, Community-Sperre und zulässige Rücknahme im freigegebenen Umfang auf questoria.info nachvollziehen. Keine Änderung fremder Bestandswelten.
- [ ] **Offen, auf Saschas Entscheidung vom 22.12.2026 nicht mehr in dieser Phase, sondern in Phase 18:** Mit echtem Browser und Tablet Kernweg und getrennte Spielstände belegen. Neu laden, erneut abschließen, zwei Geräte synchronisieren und produktive Salden mit lokalem Nachweis vergleichen. Fehler mit Reichweite, Datenstand und Rückweg melden, betroffene Aktivierung anhalten. Nach Korrektur betroffene Abnahme wiederholen.

## Abnahmekriterien

- [ ] Ausgelieferter Stand, geprüfte Sicherung, aktive Releases, reale Geräte, MCP-Ergebnisse und unabhängige Salden sind belegt. Ein lokaler Durchlauf ersetzt keinen fehlenden Live-Nachweis.
- [ ] Jede neue Veröffentlichung und ihre tatsächliche Sichtbarkeit ist den freigegebenen Probe-IDs zugeordnet. Altwelten bleiben zugänglich.

## Report-Back

22.12.2026, Zahlen und Ablauf in [docs/operations/m3.md](../../../operations/m3.md) (Sicherung, Rückweg, Community-Sichtbarkeit).

**Zunächst kein Deploy.** M3 war seit Phase 16 ausgeliefert. Das Frontend auf dem Server gleicht in allen 55 Dateien einem frischen Build, beide Kataloge haben dieselbe Prüfsumme wie das Repository. Die Reihenfolge Backend vor Frontend wurde deshalb nicht erneut durchlaufen. Der alte Client gegen das neue Backend ist in Phase 16 und in der Rückwegprobe nachgestellt. `tools/check.ps1` ist grün.

**Freigaben von Sascha (22.12.2026):** Sicherung samt lokaler Probe, Signalhafen kurz auf „community“, Freigabe von Signalhafen und Zeichenwerkstatt an `aalphones` für den Gerätetest.

**Belegt:** Sicherung `2026-12-22_1542` lokal zurückgespielt und 109 Release-Dateien gegen ihre Manifeste geprüft. Rückweg in vier Kombinationen aus Programm und Daten geprobt: Das alte Programm allein lässt neue Spielstände überschreiben, der vollständige Rückweg mit der Sicherung vom 20.12. trägt. Community an und zurück in zwölf Prüfpunkten, Spielstände unverändert. Alle vier Probewelten samt Altwelt mit 58 Medien lesbar.

**Weiterverwendet:** Probewelten, Beitrag, Medienwechsel und Salden stammen aus Phase 16 (IDs in der Matrix), es wurden keine neuen Welten angelegt. Die Betreibersperre wurde nicht erneut geprüft.

**Erste Rückmeldung aus dem Gerätetest (22.12.2026):** Stillstand nach falscher Antwort, Kopfleiste auf dem Telefon, Vorlesestimme, Kartenkreise samt Startzoom, beschnittene Figuren und leere Bildplätze sind behoben und seit dem 22.12.2026 mit Saschas Freigabe ausgeliefert (nur Frontend, Stand `42ba665`). Live mit dem Probekonto auf drei Bildschirmgrößen nachgespielt, falsche und dann richtige Antwort bei Quiz und Texteingabe. Überladene Bildschirme und zäher Spielfluss gehen in eine [eigene Neuplanung der Oberfläche](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md).

**Bestätigt:** Sascha hat die ausgelieferten Korrekturen am 22.12.2026 abgenommen („Deine fixes passen.“).

**Abgeschlossen mit offenen Punkten (Sascha, 22.12.2026):** Tablet, Ton und Vorlesen sowie zwei echte Geräte am selben Spielstand sind ungeprüft. Sie gehen als [offene Abnahme](../../../operations/m3.md#offene-abnahme) an Phase 18. Davor läuft das [Probestück](../../../planning/2026-12-22_probestueck/README.md), weil Phase 18 die Probewelten aufräumt und M3 seinen Spielfluss erst danach neu bewertet.
