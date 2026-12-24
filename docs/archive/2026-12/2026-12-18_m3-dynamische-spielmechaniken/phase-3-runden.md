# Phase 3 · Runden, Darstellung, Enthüllung und Fortsetzen

**Stand** · complete (Gesamtphase 8, lokal)

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../../conventions/) · `frontend/src/app/features/episode/`, `services/{run-store.service,savegame.service}.ts`, `ui/task-card/`, [Design](../../../design/) und [CSS](../../../conventions/css.md). Der bisherige Abschluss erhöht den Eventindex und speichert. Eine Ziehung oder Enthüllung muss bereits vor dem nächsten Abschluss gesichert sein.

## Umsetzung

- [x] Eine optionale nicht verschachtelbare Rundenfolge über einen zusammenhängenden Abschnitt der Episode abbilden. Positive feste Anzahl oder explizites Freispiel mit Beenden, Fortschritt, Start und Weiter. Wiederholen behält Aufgabe und Vergabeschlüssel. Nur die nächste Runde leert round, mission bleibt erhalten. Nach letzter Runde einmal zum Folgeevent wechseln. Leere, rückwärts gerichtete und automatisch endlos laufende Folgen ablehnen. Sterne und Statistik nur für bewertete Interaktionen zählen.
- [x] Spielstand um optionalen versionierten Laufzustand mit Release, Laufkennung, Abschnitt, Rundennummer, Schritt, Kontexten, Auswahlzustand, Interaktion, Enthüllungsstatus, Fälligkeit und offenen Vergaben ergänzen. Kompakte IDs und Ergebnisse vor Anzeige und bei Zustandswechseln speichern. Serverrevision, Offline-Puffer, Speicherbudget und Konfliktweg aus M3 nutzen. Keine Katalogkopien oder Schreibzugriffe pro Frame. Bei fehlendem Release kontrolliert abbrechen. Vorschau isolieren.
- [x] Eine gemeinsame Präsentation für Einzelansicht, Reihe, Raster, Karten, verdeckte Elemente, Text und Bilder bauen. Anzahl, Anordnung, Sichtbarkeit je Feld, Schriftgröße, erlaubte Schrift, Farbschema und Positionswechsel, Abstände, Rahmen, Hintergrund und Ton über Design-Tokens und freigegebene Medien steuern. Keine freien HTML- oder CSS-Werte. Übersetzungen und Vorlesemodus beachten.
- [x] reveal mit automatic, confirmation, successful_interaction und delay implementieren. Nur ein tatsächlich abgeschlossenes, korrektes Ergebnis des benannten Schrittes derselben Runde gilt als fachlicher Erfolg. Bestätigung getrennt behandeln. Verdeckten und sichtbaren Zustand, Schaltflächentext, Hintergrund, Sound, Text, Bild, Karte und Kombination aus Kontext oder Assets konfigurieren.
- [x] none, fade, flip, spin und pop visualisieren nur das gespeicherte Ergebnis. Bei reduzierter Bewegung direkt anzeigen. Große Ziele, Fokusführung, Maus, Touch, Tastatur und zusätzliche Kennzeichen neben Farbe vorsehen. Mehrfache Eingaben und veraltete Timer beim Schrittwechsel sperren. Schema und Bedienung dokumentieren.

## Abnahmekriterien

- [x] Neuladen vor und nach Enthüllung sowie während Animation, Verzögerung und Aufgabe erhält Ergebnis und Fortschritt. Wiederholen, Freispielende, letzte Runde und Neustart haben getrennte, reproduzierbare Zustände.
- [x] Auf Telefon und Tablet bleibt der Inhalt lesbar. Keine Lösung über Ton oder zugängliche Beschriftungen vorwegnehmen. Schnelle Mehrfacheingaben schließen jeden Schritt nur einmal ab.

## Report-Back

**Browser und Eingaben.** Lokaler Produktionsbuild in Chrome mit isoliertem Kontext und nachgebildeten HTTP-Antworten für Profil 1, Welt local, Release r1. V2-Katalog mit fünf Events, Mission `probe` aus dem V2-Schema, Pool signale mit nord/Nord und ost/Ost. `rounds` von 0 bis 3, zweimal. Start per Touch. Nach Reload und „Weiterspielen“ weiterhin Nord und Ost. In Runde zwei Ost und Nord. Doppelklick auf Weiter und Aufdecken übersprang keinen Schritt. Die acht Ergebnisse vor dem Nachspann waren je Runde und Schritt eindeutig.

**Wertung.** Bei 2 + 3 erst 4 eingeben, mit Eingabe prüfen und neu laden. Feldwert 4, ein Fehler, danach 5. Der Schritt war gelöst, der Erstversuch blieb falsch, der Schatz verdeckt. Zweite Runde gleich 5 ergab „Schatz gefunden“. Anzeige 1/2, zwei Sterne. Beim Durchlauf mit V2-Katalog zweimal sofort 5, auch nach Reload der gelösten Aufgabe blieb „Richtig!“ erhalten. Doppelklick am Ende ergab genau eine Statistikmeldung (2 Aufgaben, 2 richtig, 0 falsch), drei Sterne und run null. Nur die beiden Texteingaben zählten.

**Enthüllung.** Reload bei „Bereit?“ blieb verdeckt. Im DOM stand kein Zieltext. Die Komponente liest nur die aktive Seite vor und ersetzt versteckte Felder auch im Sprechtext. Nach Bestätigung und Reload stand „Ziel: Nord“ weiterhin da. Nach der letzten Runde einmal zum Nachspann. Bei 5000 ms Verzögerung blieb die Fälligkeit über den Reload unverändert, dann erschien „Im Hafen“. Für Freispiel einen einzelnen Bestätigungsschritt wiederholen. Chrome meldete beim Reload eine laufende Pop-Animation nach rund 117 ms, danach weiter „Freies Ziel“. Mit reduzierter Bewegung war der Animationsname none. Start per Tastatur, zwei Runden, Freispiel beenden führte zum Folgeevent. „Von vorn anfangen“ ergab neue Kennung und neuen Seed, leere Ergebnisse und Start. Mit vorgeschaltetem compose (sum aus 2 und 3) blieb mission.wert in Runde 2 und nach dem Freispielende 5, round war leer.

**Darstellung und Grenzen.** Sichtprüfung mit emuliertem Touch bei 360 × 740 und 768 × 1024 CSS-Pixeln. Karten, Aufgabentext, Rundenanzeige und Schaltflächen lesbar, keine horizontale Seitenüberbreite. Ein erster Durchlauf zeigte nicht laufende Animationen wegen unterschiedlicher Keyframe-Namen. Nach der Korrektur im Browser nachgemessen. Der nachgebildete Transport lieferte keinen Service Worker und zunächst keine passende Antwort auf die Statistikmeldung. Die Zählung wurde mit korrigierter Antwort wiederholt. Kein Nachweis für Offline-Start, echte Lautsprecherausgabe, Hardware oder Serverbetrieb. Die Vorschau bleibt gemäß ADR-034 flüchtig, Reload wurde im Spielerpfad geprüft.

**Autorenprüfung und Build.** PHP DefinitionSchema validierte alle drei V2-Missionsbeispiele, DraftGraph die neue Mission auch mit free. Start 3 vor Ende 1 und ein reiner Rechenabschnitt ergaben invalid_rounds, count 0 und Verschachtelung invalid_definition, generate als Erfolgsquelle invalid_step. TypeScript ohne Ausgabe, Angular-Lint, PHP-CS-Fixer im Prüfmodus gemäß Composer und Produktionsbuild erfolgreich. Bestehende CSS-Budgetwarnungen. Kein Push oder Deploy.
