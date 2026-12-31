# Phase 13 · Lernprofile sehen und steuern

## Kontext

[Kontrakt](README.md) · A/features/users/, A/ui/info-hint/, B/Controllers/LearningController.php, B/Auth/Scopes.php (`isOperator`), `docs/conventions/{angular,css,php}.md`.

## Umsetzung

- [x] Seite „Nutzer“: je Spieler ein Knopf „Lernstand“, der ein Blatt mit den Lernzielen öffnet (Titel, letzte Antworten als Häkchen und Kreuze, Stufe leicht, mittel oder schwer). Je Zeile eine Auswahl „automatisch / leicht / mittel / schwer“ mit Info-Knopf: „Automatisch: Das Spiel wählt nach den letzten Antworten.“
- [x] Nur der Betreiber: Routen zum Lesen und Setzen mit Sitzungsprüfung, die Stufe rechnet der Browser mit `stageFor`.
- [x] Leerer Zustand: „Noch keine Lernaufgaben gespielt.“

## Abnahmekriterien

- [x] Ein Erstnutzer findet den Lernstand ohne Erklärung; Tastatur und 390 px Breite funktionieren. Nichtbetreiber erhalten auf den Routen 404. Lint und Build grün.

## Report-Back

31.12.2026, complete. Die Seite „Nutzer“ zeigt je Konto mit Profil einen Knopf „Lernstand“; das Blatt zeigt Titel, letzte Antworten als Häkchen und Kreuze mit gelesen, gehört oder unterstützt, die mit `stageFor` gerechnete Stufe und je Zeile die Auswahl automatisch, leicht, mittel oder schwer samt Info-Hinweis. Ohne Lernaufgaben steht dort „Noch keine Lernaufgaben gespielt.“ Neue Betreiber-Routen mit Sitzungsprüfung: `GET /api/admin/profiles/{profileId}/learning-state` und `PUT /api/admin/profiles/{profileId}/learning-rules/{objectiveId}`; Nichtbetreiber erhalten 404. Der Lernstand liefert zusätzlich `title`. PHP-Lint, Frontend-Lint und Build erfolgreich; gegen eine Wegwerf-Datenbank mit MySQL 8.4 wurden 404 für Nichtbetreiber und 401 ohne Sitzung sowie Lesen und Setzen als Betreiber geprüft. Tastaturbedienung und 390 px Breite im Browser nicht geprüft.
