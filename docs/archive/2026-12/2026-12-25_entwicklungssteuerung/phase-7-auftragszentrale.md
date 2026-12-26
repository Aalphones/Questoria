# Phase 7 · Auftragszentrale im Browser

## Kontext

[Kontrakt](README.md#kontrakt) · [Konzept](../../../planning/2026-12-25_mcp-first-konzept.md) Abschnitt zur Verwaltungsoberfläche. B/Development/Board.php, `backend/public/index.php`, B/Controllers/GuideController.php als Muster. A: `app.routes.ts`, `routing/`, `ui/` (Rahmen aus dem Spielausbau), `features/guides/` und `features/users/` als Muster, `services/`. Skills: `lang-angular`, `mode-web-frontend`.

Fehlerklassen: `@keyframes` in gekapselten Styles laufen ins Leere, wenn sie über Variablen angesprochen werden. `fetch` wirft nicht bei Fehlerstatus.

Kein Entwurf: frei im vorhandenen Rahmen. Maßstab ist das Telefon quer, Hochformat und Desktop funktionieren ebenfalls.

## Umsetzung

- [x] Routen unter `/api/development`: Vorschläge lesen und einzeln lesen, Vorschlag entscheiden, Aufträge lesen und einzeln lesen, Auftrag entscheiden, Auftrag anlegen. Sie rufen dieselben Funktionen wie die Werkzeuge. Autoren lesen Eigenes, entscheiden darf nur der Betreiber.
- [x] A `features/development/`, Route `/development` mit `authorGuard`, Menüpunkt „Entwicklung“ mit der Zahl wartender Freigaben.
- [x] Ansicht „Vorschläge“: Liste mit Zustand und Fortschritt, Einzelseite mit Konzepttext, Aufträgen und den Knöpfen Annehmen, Ablehnen, Plan freigeben.
- [x] Ansicht „Aufträge“: Tafel mit den Spalten Freigabe, Offen, In Arbeit, Abnahme, Fertig, Blockiert (mit Gescheitert); auf schmalen Schirmen eine Spalte je Wisch oder Reiter. Jede Karte zeigt Art, Titel, Priorität und „wartet auf …“. Knöpfe nur für erlaubte Übergänge; Ziehen am Rechner nur auf erlaubte Spalten.
- [x] Einzelseite eines Auftrags: Beschreibung, Abnahmekriterien, Ergebnis mit Belegen, Vorgänger und Nachfolger, Verlauf.
- [x] Leerer Zustand erklärt in zwei Sätzen, wie ein Vorschlag entsteht. Jede nicht offensichtliche Aktion hat eine kurze Erklärung am i-Zeichen.

## Abnahmekriterien

- [x] Telefon quer und hochkant ohne waagerechtes Scrollen der ganzen Seite; alle Entscheidungen ohne Ziehen erreichbar.
- [x] Ein Autor sieht keine Entscheidungsknöpfe und bekommt bei direktem Aufruf der Route 403.
- [x] `tools/check.ps1` ist grün; Sichtprobe mit `tools/browser/shot.cjs` in beiden Formaten.

## Report-Back

Umgesetzt am 26.12.2026, nicht ausgeliefert. Die Zahl wartender Freigaben ist die Summe aus zu entscheidenden Vorschlägen, freizugebenden Entwürfen und wartenden Abnahmen; sie steht nur beim Betreiber, im Menü der Galaxie. Zusätzlich führt „Mein Profil“ zur Auftragszentrale. Vorschläge und Aufträge haben eigene Adressen (`/development`, `/development/jobs`), schmale Schirme zeigen die Tafel als Reiter. Jede Entscheidung läuft über eine Rückfrage mit Notiz, auch das Ziehen am Rechner.

Belegt: `tools/check.ps1` grün. 33 Proben der neuen Routen gegen das echte Backend mit Wegwerf-MySQL (Autor und Spieler bekommen 403 auf Entscheidungen bzw. die Routen). Sichtprobe in 844×390, 390×844 und am Rechner gegen eine nachgebildete API, dazu ein Durchlauf der gebauten Oberfläche gegen das echte Backend (annehmen, anlegen, blockieren). Statt `shot.cjs` lief ein eigenes Skript auf `tools/browser/lib.cjs`, weil Anmeldung und Antworten nötig waren.

Nicht belegt: MariaDB, echtes Telefon (Berührung, Wischen).
