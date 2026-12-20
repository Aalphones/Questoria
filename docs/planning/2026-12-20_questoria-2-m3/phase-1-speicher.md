# Phase 1 · Spielstand und Versionsschutz

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · ADR-009 und ADR-031, A/models/savegame.types.ts, A/services/savegame.service.ts, B/{Controllers/SavegameController,Validators/SavegameValidator,Repositories/SavegameRepository,Authoring/Access}.php, B/Migrations/sql/026_savegames_v2.sql. Verstanden sind der vollständige PUT, die Erstinsert-Kollision und das UPDATE mit erwarteter Revision. Die Tabelle hat bereits den Schlüssel Profil/Welt.

## Umsetzung

- [ ] ADR-034 in docs/decisions/034-spielstand-und-konflikte.md für Format, Journal und Konfliktgrenzen aus Phasen 1–2 schreiben. Vor Vergabe Nummer erneut abgleichen. Keine neue Tabelle. compareAndSave und die bestehende Autorisierung beibehalten.
- [ ] In A/models/world-progress.types.ts WorldProgressV2 und in A/services/savegame-codec.ts decodeState und encodeState ergänzen. V2 verlustfrei lesen, bestehende Arrays deduplizieren, fehlende Konten und Listen leer, fehlenden Release null setzen. Position, Stufe, Lauf, Karten, Versuche und Varianten erhalten. Unbekannte oder nicht interpretierbare Daten schreibgeschützt lassen und verständlich melden. Keine Rückkehr zum verworfenen Altformat 1.
- [ ] SavegameService.ensureLoaded und fromServer einschließlich bestehendem sessionStorage-Puffer über den Codec führen. Bestehende offene v2-Einträge nur mit passender Revision übernehmen, abweichende separat sichern. V3 erst bei regulärem Schreiben aktivieren, keine Massenumschreibung. SavegameValidator akzeptiert 2 und 3. Im selben Datenbankvorgang unter Revisionsprüfung 3→2 sperren, auch bei aktueller Revision. 409 für veraltete Revision, 422 mit update_required für Downgrade oder unbekannte Version. Altes Frontend kann v3 nicht sicher bearbeiten.
- [ ] Bei v3 gebundene Welt und releaseId in upsert über Access::play prüfen, null nur für ungebundenen Zustand ohne laufendes Spiel zulassen. Fehlendes Recht wie bisher verbergen. Vorschau ohne echten Save. Client vor Speicherung und Server bei extractStateJson auf Größe prüfen, bei Überschreitung letzten gültigen Stand behalten und Ursache anzeigen. Betriebsdoku zur Reihenfolge Backend vor Frontend ergänzen.

## Abnahmekriterien

- [ ] Bestehender v2-Stand lädt mitsamt angefangener Episode. Ein altes Gerät kann einen aktualisierten Stand weder mit alter noch mit aktueller Revision überschreiben. Unbekannte Versionen und zu große Saves verändern keine Zeile.
- [ ] Zwei erste PUTs mit Revision 0 ergeben eine Anlage und einen Konflikt. Fremdprofil, entzogener Weltzugriff und fremder Release schreiben nichts.

## Report-Back
