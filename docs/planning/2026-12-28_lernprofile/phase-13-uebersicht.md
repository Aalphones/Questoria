# Phase 13 · Lernprofile sehen und steuern

## Kontext

[Kontrakt](README.md) · A/features/users/, A/ui/info-hint/, B/Controllers/LearningController.php, B/Auth/Scopes.php (`isOperator`), `docs/conventions/{angular,css,php}.md`.

## Umsetzung

- [ ] Seite „Nutzer“: je Spieler ein Knopf „Lernstand“, der ein Blatt mit den Lernzielen öffnet (Titel, letzte Antworten als Häkchen und Kreuze, Stufe leicht, mittel oder schwer). Je Zeile eine Auswahl „automatisch / leicht / mittel / schwer“ mit Info-Knopf: „Automatisch: Das Spiel wählt nach den letzten Antworten.“
- [ ] Nur der Betreiber: Routen zum Lesen und Setzen mit Sitzungsprüfung, die Stufe rechnet der Browser mit `stageFor`.
- [ ] Leerer Zustand: „Noch keine Lernaufgaben gespielt.“

## Abnahmekriterien

- [ ] Ein Erstnutzer findet den Lernstand ohne Erklärung; Tastatur und 390 px Breite funktionieren. Nichtbetreiber erhalten auf den Routen 404. Lint und Build grün.

## Report-Back
