# Phase 3 · Runden, Darstellung, Enthüllung und Fortsetzen

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../conventions/) · `frontend/src/app/features/episode/`, `services/{run-store.service,savegame.service}.ts`, `ui/task-card/`, [Design](../../design/) und [CSS](../../conventions/css.md). Der bisherige Abschluss erhöht den Eventindex und speichert. Eine Ziehung oder Enthüllung muss bereits vor dem nächsten Abschluss gesichert sein.

## Umsetzung

- [ ] Eine optionale nicht verschachtelbare Rundenfolge über einen zusammenhängenden Abschnitt der Episode abbilden. Positive feste Anzahl oder explizites Freispiel mit Beenden, Fortschritt, Start und Weiter. Wiederholen behält Aufgabe und Vergabeschlüssel. Nur die nächste Runde leert round, mission bleibt erhalten. Nach letzter Runde einmal zum Folgeevent wechseln. Leere, rückwärts gerichtete und automatisch endlos laufende Folgen ablehnen. Sterne und Statistik nur für bewertete Interaktionen zählen.
- [ ] Spielstand um optionalen versionierten Laufzustand mit Release, Laufkennung, Abschnitt, Rundennummer, Schritt, Kontexten, Auswahlzustand, Interaktion, Enthüllungsstatus, Fälligkeit und offenen Vergaben ergänzen. Kompakte IDs und Ergebnisse vor Anzeige und bei Zustandswechseln speichern. Serverrevision, Offline-Puffer, Speicherbudget und Konfliktweg aus M3 nutzen. Keine Katalogkopien oder Schreibzugriffe pro Frame. Bei fehlendem Release kontrolliert abbrechen. Vorschau isolieren.
- [ ] Eine gemeinsame Präsentation für Einzelansicht, Reihe, Raster, Karten, verdeckte Elemente, Text und Bilder bauen. Anzahl, Anordnung, Sichtbarkeit je Feld, Schriftgröße, erlaubte Schrift, Farbschema und Positionswechsel, Abstände, Rahmen, Hintergrund und Ton über Design-Tokens und freigegebene Medien steuern. Keine freien HTML- oder CSS-Werte. Übersetzungen und Vorlesemodus beachten.
- [ ] reveal mit automatic, confirmation, successful_interaction und delay implementieren. Nur ein tatsächlich abgeschlossenes, korrektes Ergebnis des benannten Schrittes derselben Runde gilt als fachlicher Erfolg. Bestätigung getrennt behandeln. Verdeckten und sichtbaren Zustand, Schaltflächentext, Hintergrund, Sound, Text, Bild, Karte und Kombination aus Kontext oder Assets konfigurieren.
- [ ] none, fade, flip, spin und pop visualisieren nur das gespeicherte Ergebnis. Bei reduzierter Bewegung direkt anzeigen. Große Ziele, Fokusführung, Maus, Touch, Tastatur und zusätzliche Kennzeichen neben Farbe vorsehen. Mehrfache Eingaben und veraltete Timer beim Schrittwechsel sperren. Schema und Bedienung dokumentieren.

## Abnahmekriterien

- [ ] Neuladen vor und nach Enthüllung sowie während Animation, Verzögerung und Aufgabe erhält Ergebnis und Fortschritt. Wiederholen, Freispielende, letzte Runde und Neustart haben getrennte, reproduzierbare Zustände.
- [ ] Auf Telefon und Tablet bleibt der Inhalt lesbar. Keine Lösung über Ton oder zugängliche Beschriftungen vorwegnehmen. Schnelle Mehrfacheingaben schließen jeden Schritt nur einmal ab.

## Report-Back
