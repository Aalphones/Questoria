# Phase 9 – Spielstände konfliktfest fortsetzen

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-009/020/031, backend/src/{Controllers/SavegameController,Repositories/SavegameRepository,Validators/SavegameValidator}.php, frontend/src/app/{models/savegame.types,services/savegame.service,routing/difficulty-chosen.guard}.ts. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Langsame Antworten, Tabwechsel, Netzverlust und zwei Geräte führen weder zu stillem Überschreiben noch doppelter Auszahlung. Reload öffnet den richtigen Ort ohne erneute Stufenwahl. Profilwechsel übernimmt keinen fremden Puffer.

## Umsetzung

- [x] Neue Migration für Revision und Weltbezug einführen. Version 1 beim lokalen Umstieg nach Sicherung aus dem aktiven Bestand nehmen, keine Nutzdaten außerhalb des lokalen Ziels löschen. Profilbesitz und Weltzugriff vor Liste, Lesen und Schreiben prüfen. Erstanlage und Update atomar vergleichen, Nutzlast undurchsichtig halten.
- [x] Je Profil und Welt nur einen PUT gleichzeitig senden, Folgestände bündeln. Offline-Einträge mit Account, Profil, Welt und Basisrevision isolieren. Bei Konflikt Serverstand holen, nur monotone Mengen vereinigen, sonst Serverstand mit Hinweis verwenden. Belohnung, stabilen Anspruchsschlüssel und Missionsabschluss gemeinsam speichern. Keine neu erzeugte runId als alleinige Quittung.
- [x] Jüngste zugängliche Welt, Release, Stufe und Ort vor den Guards wiederherstellen. Profilfelder als Quelle ablösen. Versionierten worldProgress samt reservierten Feldern aus ADR-031 dokumentieren. Rückweg nur mit passendem gesichertem Stand.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**Stand** complete. Migration 026 legt savegames_v2 mit Welt-Fremdschlüssel und Primärschlüssel aus Profil und Welt an. Vor dem lokalen Wechsel Schreibzugriffe stoppen und die lokale Datenbank sichern. Die bisherige Tabelle bleibt unangetastet. Rückweg nur mit passender Sicherung und zugehörigem Programmstand. Kein Deploy.

**Format** Version 2 hält settings.difficultyLevel und run. episode_id und node_id verweisen auf Mission und Ortskarte, beide leer bezeichnet die Etappenkarte. worldProgress.version 1 enthält releaseId, completedMissions und receipts. Der Anspruch besteht aus Welt, Mission und completion innerhalb eines Profils. Sterne als Bestwert, Quittung, Missionsabschluss und Ende des Laufs gehen zusammen an den Server. Reserviert sind base, resources, items und production als Objekte sowie blueprints und medals als ID-Mengen. Bei Konflikten bleiben Ort, Lauf, Stufe und Wirtschaft vom Server. Nur beim gleichen Release werden fehlende Abschlüsse, Quittungen, freigelegte Kacheln, Baupläne und Medaillen ergänzt.

**Nachweis** In isoliertem MySQL mit synthetischem Profil vor Migration 026 die alte Tabelle gesichert. Danach ein alter und null aktive Einträge. Zwei PHP-Prozesse erhielten bei Basis 0 einmal Revision 1 und einmal Konflikt, bei Basis 1 einmal Revision 2 und einmal Konflikt. Leeres JSON-Objekt blieb erhalten. Controller mit lokaler Spieleridentität vor Sperre ein Eintrag mit Revision 2, danach leere Liste und 404 bei Lesen und Schreiben. Unbekanntes Profil 404. Versionen 1 und 3 und Übergröße 422. PHP-Syntax, Typecheck, Lint, Standard- und Vorschau-Build erfolgreich. CSS-Budgetwarnungen im Standardbuild.

**Grenzen** Am Code geprüft sind ein laufender PUT pro Tab, Account, Profil und Welt, Nachreichen mit bestätigter Basis, Wiederaufnahme vor der Stufenentscheidung und Trennung der Tab-Speicher. Offene Änderungen überleben Reload im selben Tab, Schließen des Tabs kann sie verlieren. Keine Geräteprobe mit Netzunterbrechung, langsamen Antworten und Profilwechsel. Keine Nutzdaten migriert. Die isolierte Instanz ist beendet.
