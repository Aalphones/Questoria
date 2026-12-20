# Phase 1 · Spielstand und Versionsschutz

Status: complete · 20.12.2026

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · ADR-009 und ADR-031, A/models/savegame.types.ts, A/services/savegame.service.ts, B/{Controllers/SavegameController,Validators/SavegameValidator,Repositories/SavegameRepository,Authoring/Access}.php, B/Migrations/sql/026_savegames_v2.sql. Verstanden sind der vollständige PUT, die Erstinsert-Kollision und das UPDATE mit erwarteter Revision. Die Tabelle hat bereits den Schlüssel Profil/Welt.

## Umsetzung

- [x] ADR-034 in docs/decisions/034-spielstand-und-konflikte.md für Format, Journal und Konfliktgrenzen aus Phasen 1–2 schreiben. Vor Vergabe Nummer erneut abgleichen. Keine neue Tabelle. compareAndSave und die bestehende Autorisierung beibehalten.
- [x] In A/models/world-progress.types.ts WorldProgressV2 und in A/services/savegame-codec.ts decodeState und encodeState ergänzen. V2 verlustfrei lesen, bestehende Arrays deduplizieren, fehlende Konten und Listen leer, fehlenden Release null setzen. Position, Stufe, Lauf, Karten, Versuche und Varianten erhalten. Unbekannte oder nicht interpretierbare Daten schreibgeschützt lassen und verständlich melden. Keine Rückkehr zum verworfenen Altformat 1.
- [x] SavegameService.ensureLoaded und fromServer einschließlich bestehendem sessionStorage-Puffer über den Codec führen. Bestehende offene v2-Einträge nur mit passender Revision übernehmen, abweichende separat sichern. V3 erst bei regulärem Schreiben aktivieren, keine Massenumschreibung. SavegameValidator akzeptiert 2 und 3. Im selben Datenbankvorgang unter Revisionsprüfung 3→2 sperren, auch bei aktueller Revision. 409 für veraltete Revision, 422 mit update_required für Downgrade oder unbekannte Version. Altes Frontend kann v3 nicht sicher bearbeiten.
- [x] Bei v3 gebundene Welt und releaseId in upsert über Access::play prüfen, null nur für ungebundenen Zustand ohne laufendes Spiel zulassen. Fehlendes Recht wie bisher verbergen. Vorschau ohne echten Save. Client vor Speicherung und Server bei extractStateJson auf Größe prüfen, bei Überschreitung letzten gültigen Stand behalten und Ursache anzeigen. Betriebsdoku zur Reihenfolge Backend vor Frontend ergänzen.

## Abnahmekriterien

- [x] Bestehender v2-Stand lädt mitsamt angefangener Episode. Ein altes Gerät kann einen aktualisierten Stand weder mit alter noch mit aktueller Revision überschreiben. Unbekannte Versionen und zu große Saves verändern keine Zeile.
- [x] Zwei erste PUTs mit Revision 0 ergeben eine Anlage und einen Konflikt. Fremdprofil, entzogener Weltzugriff und fremder Release schreiben nichts.

## Report-Back

Lokal am 20.12.2026 über PHP-CGI 8.5.12 mit dem API-Einstieg, einer temporären Sitzung und MySQL 8.4.9 geprüft. Isolierte Instanz mit der Originaltabelle aus Migration 026 und Beispieldaten für Profile, Welten, Releases und Rechte. Keine Verbindung zum Betrieb. Die Instanz ist beendet.

| Eingabe | Beobachtung |
|---|---|
| Zwei PUTs für Profil 1, Welt alpha, Revision 0, v2 | Ein Stand mit Revision 1, einmal 409 mit `current_revision: 1`. |
| v2 mit Weltfortschritt 1, Release a1, ep1 auf map, Schritt 4, Seed 42, Stufe easy, Versuch 3, Varianten a und b, doppelte Kachel m und Medaille gold | Der separat mit strict kompilierte Codec lieferte v3 mit Weltfortschritt 2, je einer Kachel und Medaille, leeren fehlenden Konten und erhaltenem Lauf. PUT mit Revision 1 bestätigte Revision 2 samt Position, Stufe, Lauf, Versuchen und Varianten. Ohne Weltblock blieb der Lauf beim Dekodieren erhalten und das Release war null. |
| v2 mit Revision 1 und 2 gegen v3, anschließend v4 mit Revision 2 | Erst 409 mit `current_revision: 2`, dann zweimal 422 mit `update_required`. |
| UTF-8-Feld mit é bis zur Grenze, danach ein weiteres é. Separater PUT mit 262145 ASCII-Zeichen allein im Stufenfeld | Browser-Codec akzeptierte 262144 Bytes und lehnte 262146 ab. PHP lieferte 422 mit Größenhinweis. |
| Fremdprofil 2, Welt beta mit entzogener Freigabe, Release b1 von beta für alpha, Lauf ohne Release | Dreimal 404, dann 422. Die abschließende Abfrage ergab weiterhin ausschließlich Profil 1, alpha, Revision 2 mit unverändertem Zeitstempel 18:07:25.554181. |

TypeScript ohne Ausgabe, Angular-Lint, Produktionsbuild und PHP-CS-Fixer 3.95.18 mit Projektkonfiguration erfolgreich. Der Build meldet Größenwarnungen für unveränderte Stylesheets. Die Puffer- und Vorschaupfade wurden am Code geprüft. Eine Browserabnahme ist damit nicht belegt.

Abweichung zur Reihenfolge in Phase 2. Die Mengenvereinigung entfällt bereits beim Konflikt nach PUT, damit auch ein erst während des Versands überholter Altstand separat erhalten bleibt. Bis zum Journal liegen solche Konflikte nur im jeweiligen Tab.
