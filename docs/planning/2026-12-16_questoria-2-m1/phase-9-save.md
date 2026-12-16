# Phase 9 – Spielstände konfliktfest fortsetzen

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-009/020/031, backend/src/{Controllers/SavegameController,Repositories/SavegameRepository,Validators/SavegameValidator}.php, frontend/src/app/{models/savegame.types,services/savegame.service,routing/difficulty-chosen.guard}.ts. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Langsame Antworten, Tabwechsel, Netzverlust und zwei Geräte führen weder zu stillem Überschreiben noch doppelter Auszahlung. Reload öffnet den richtigen Ort ohne erneute Stufenwahl. Profilwechsel übernimmt keinen fremden Puffer.

## Umsetzung

- [ ] Neue Migration für Revision und Weltbezug einführen. Version 1 beim lokalen Umstieg nach Sicherung aus dem aktiven Bestand nehmen, keine Nutzdaten außerhalb des lokalen Ziels löschen. Profilbesitz und Weltzugriff vor Liste, Lesen und Schreiben prüfen. Erstanlage und Update atomar vergleichen, Nutzlast undurchsichtig halten.
- [ ] Je Profil und Welt nur einen PUT gleichzeitig senden, Folgestände bündeln. Offline-Einträge mit Account, Profil, Welt und Basisrevision isolieren. Bei Konflikt Serverstand holen, nur monotone Mengen vereinigen, sonst Serverstand mit Hinweis verwenden. Belohnung, stabilen Anspruchsschlüssel und Missionsabschluss gemeinsam speichern. Keine neu erzeugte runId als alleinige Quittung.
- [ ] Jüngste zugängliche Welt, Release, Stufe und Ort vor den Guards wiederherstellen. Profilfelder als Quelle ablösen. Versionierten worldProgress samt reservierten Feldern aus ADR-031 dokumentieren. Rückweg nur mit passendem gesichertem Stand.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
