# Phase 18 · Bereinigung und Abschluss

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · docs/operations/m3.md, [Backup](../../../operations/backup.md), tools/m2/probes/probewelten-loeschen.sql als historischer Hinweis zur Fremdschlüsselreihenfolge, aktuelle B/Migrations/sql/ und beide Planübersichten. Der M2-Datensatz ist kein Löschziel.

## Umsetzung

- [x] Aus Phase 17 übernommen: Tablet, Ton und Vorlesen sowie zwei echte Geräte am selben Spielstand mit Sascha prüfen oder auf seine Entscheidung ausdrücklich als ungeprüft ausweisen. Vor dem Aufräumen, weil es die Probewelten braucht.
- [x] Neue Testobjekte aus dem Protokoll gegen Eigentümer, Welt-ID, Freigaben, Beiträge, Assets und Saves abgleichen. Dauerhaft zu behaltende Beispiele ausdrücklich ausnehmen. Sichtbarkeit gemäß Freigabe zurücknehmen. Vor Löschung genaue Vorschau mit Anzahl je Tabelle und Dateipfaden, frische Sicherung und Probe auf deren Kopie. Nur nach eigener Löschfreigabe und nur die bestätigten IDs bereinigen. Keine pauschale Löschung von Konten, Präfixen oder storage. Bei unklaren Referenzen Bestand sichern und offen melden.
- [x] Danach Katalog, Rechte, übrige Welten, Medien und Spielstände mit Ausgangslage vergleichen. Keine produktiven Daten in Berichte kopieren. Gewollt behaltene Beispiele und ungeklärte Reste getrennt ausweisen.
- [x] Finale Kriterien und Teilplan anhand der Belege abgleichen. T/README.md, docs/PROJECT.md, docs/code-map.md, Betrieb, Masterplan § 9 und STATE.md auf tatsächlichen Stand bringen. Architekturentscheidungen verlinken. Summary, Files touched, Commits, Deviations from plan und Follow-ups beider Pläne füllen. Erst bei erfüllten Pflichtkriterien beide Ordner gemeinsam ins Monatsarchiv verschieben und eingehende wie ausgehende Links reparieren.

## Abnahmekriterien

- [x] Jedes Probeobjekt ist als bewusst behalten, entfernt oder offen ausgewiesen. Offene Pflichtpunkte verhindern die Fertigmeldung.
- [x] Der Abschlussbericht trennt ausgelieferte Funktionen, manuell belegte Ergebnisse, Einschränkungen und Restarbeiten. Beide Übersichten und der Masterplan stimmen überein.

## Report-Back

**Stand 24.12.2026: erledigt.** Sascha hat die Löschung freigegeben und das SQL ausgeführt, danach wurden die Serverdateien entfernt.

Sicherung `2026-12-24_0758`, auf der Kopie zurückgespielt und geprüft. Skript [tools/m3/probedaten-loeschen.sql](../../../../tools/m3/probedaten-loeschen.sql), Probe darauf: die übrigen Zeilen sind inhaltsgleich, unter `drafts/` passen danach Datensätze und Dateien zusammen.

| Tabelle | vorher | gelöscht | nachher |
|---|---|---|---|
| worlds | 10 | 6 | 4 |
| users / player_profiles | 3 / 5 | 2 / 4 | 1 / 1 |
| drafts / draft_objects / draft_requests | 17 / 466 / 217 | 13 / 272 / 84 | 4 / 194 / 133 |
| world_releases / release_objects / release_requests / release_reviews | 7 / 118 / 26 / 7 | 6 / 116 / 25 / 6 | 1 / 2 / 1 / 1 |
| world_assets / world_objects / world_grants | 200 / 283 / 6 | 74 / 89 / 6 | 126 / 194 / 0 |
| contributions / contribution_decisions | 4 / 1 | 4 / 1 | 0 / 0 |
| preview_links / preview_packages | 1 / 8 | 1 / 7 | 0 / 1 |
| savegames_v2 / statistics | 12 / 9 | 12 / 2 | 0 / 7 |
| audit_log / mcp_tokens / oauth_codes / job_requests | 148 / 536 / 14 / 32 | 84 / 195 / 9 / 28 | 64 / 341 / 5 / 4 |

Dateien: 87 Pfade unter `backend/storage/` (74 `drafts/`, 6 `releases/`, 7 `packages/`).

Mit entfallen Saschas Spielstand und Statistik in der Probewelt „Signalhafen“. Behalten: beide „Wächter von Paris“, „Probestück Altstadt“ und ihr nie veröffentlichter erster Anlauf (`7484e4b3…`), außerdem die OAuth-Anmeldungen von Programmen (ohne Konto und Rechte).

**Vergleich danach.** Datenbank (Sicherung `2026-12-24_0904`) gegen „Sicherung davor + Löschskript auf der Kopie“: Welten, Rechte, Entwürfe, Releases, Medien und Spielstände sind gleich. Abweichungen nur aus laufender Nutzung von aalphones (Anmeldezeit, neue Zugangstoken, Protokoll, Anfragenzähler). Dateien (Sicherung `2026-12-24_0907`): von 568 sind 256 übrig, genau die erwarteten, inhaltlich unverändert. 64 Release-Dateien passen zu ihren Manifesten.

**Offen:** nichts an den Probedaten. Ungeprüfte Geräte- und Tonfälle stehen unter [Offene Abnahme](../../../operations/m3.md#offene-abnahme).
