# Phase 8 · Audiovergleich und gemeinsame Worker-Integration

Die erste Station führt alle vier Vergleiche aus dem [Audiovergleich](phase-8-musik.md) durch und integriert die freigegebenen Betriebsarten im selben Auftrag. Danach übernimmt die zweite Station die Bühnensteuerung. Keine weiteren Stationen anlegen.

## Vergleich und Entscheidung

| Pilot | Vergleich | Nachweis für die Übernahme |
|---|---|---|
| ACE-Music V1 Flash | ACE-Step 1.5, für vorgegebene eigene Noten zusätzlich eine feste Instrumentalwiedergabe | Besser nutzbare eigenständige Hintergrundmusik oder bestätigte Wiedergabe vollständig vorgegebener eigener Noten. Beide Fähigkeiten getrennt bewerten |
| Stable Audio 3 Small-SFX | Stable Audio 3 Medium | Geringere Laufzeit oder geringerer Speicherbedarf bei gleichwertig nutzbaren kurzen Geräuschen |
| Stable Audio 3 Small-Music | Bisheriger Musikpfad mit ACE-Step 1.5 | Geringere Laufzeit oder geringerer Speicherbedarf bei gleichwertig nutzbarer Hintergrundmusik und sauberem Übergang |
| VoxCPM2 | Qwen3-TTS und Piper | Bessere Aussprache, Verständlichkeit oder Stimmkonstanz in mehreren deutschen Szenen ohne verschlechterte Pflichtmerkmale |

- Je Kandidat vor der Probe tatsächlich verfügbare Hardware, Version, Modellbedingungen, lokale Ausführbarkeit und Platzbedarf prüfen. Isoliert mit eigenen neutralen Beispielen und gleicher Zieldauer sowie Lautheit vergleichen. Keine produktive Modellumschaltung, keine fremden Stimmen oder geschützten Musikvorlagen. Keine externen Generierungsdienste.
- Wiederholte Läufe mit dokumentierten Eingaben, Arbeitsablauf, Modellversion, Laufzeit, Speicherbedarf, Ausfällen und verwertbaren Ergebnissen erfassen. Bei Musik Klang, Schnitt und Schleife getrennt beurteilen. Bei Flash die Abweichungen von Tonhöhe, Einsatz und Dauer vor dem Schleifenschnitt festhalten. Freie Musik allein belegt keine Notentreue.
- Hörproben vor dem Einbau zur Auswahl vorlegen. Pro Modell und Betriebsart im Phasenbericht Ergebnis, Vergleich, Nachweise, Hörentscheidung und verbleibende Grenzen festhalten. **Erfolgreich** bedeutet reproduzierbarer Nutzen nach Tabelle, brauchbare Ausgabe im Medienvertrag, tragbarer lokaler Ressourcenbedarf, geklärte Nutzungsbedingungen und bestätigte Hörprobe. **Offen** bedeutet fehlende Messung, Freigabe oder Voraussetzung. **Nicht bestanden** bedeutet kein belegter Vorteil oder unzureichende Ausgabe. Ein fehlender Nachweis ist kein Erfolg.
- Besteht nur ein Teil, nur die bestätigten Betriebsarten übernehmen. Fehlende Voraussetzungen benennen. Offene oder negative Ergebnisse blockieren weder weitere Vergleiche noch die Bühnensteuerung.

## Ein gemeinsamer Einbau

1. Pro Modell und Betriebsart Vergleich, Messwerte, Hörfreigabe und Entscheidung getrennt festhalten. Bei Wiederaufnahme vorhandene Nachweise verwenden und nur fehlende Schritte ergänzen.
2. Alle erfolgreichen Modi als wählbare Optionen in einem Durchgang einbauen. Modelladapter trennen, gemeinsame Auftragsprüfung, MCP-Auswahl, Fähigkeiten, Fehlerbehandlung und Dokumentation einmal aktualisieren. Ohne bestätigten Modus entfällt der Einbau.
3. Für jeden eingebauten Modus den unten beschriebenen Laborauftrag nachweisen. Bestand und Rückfall gemeinsam prüfen. Keine Veröffentlichung und kein automatischer Standardwechsel. Den Bericht an die Bühnensteuerung und Phase 9 übergeben.

## Umsetzung und Abnahme der Integration

- `tools/worker/worker.mjs` behält Auftragsannahme und Statusmeldungen. Musik und Geräusche nutzen die gemeinsamen Prüfungen, Aufbereitung und Ausgabe in `tools/worker/audio.mjs` mit getrennten Modelladaptern. `loop.mjs` nur für ausdrücklich vorgesehene Schleifen verwenden. Für Sprache `speech-routes.mjs`, `speech-capabilities.mjs` und `backend/src/Authoring/SpeechVoices.php` erweitern. Keine neue Fähigkeit für ungeprüfte Stimmen oder Lautaufnahmen ableiten.
- `backend/src/Authoring/{AudioJobs,Jobs}.php`, `backend/src/Mcp/{AuthorTools,WorkerTools,ContentSchemaCatalog}.php` und `backend/src/Development/WorkerTelemetry.php` aufeinander abstimmen. Über MCP nur geprüfte Modell- und Moduskennungen anbieten. Ohne Modellangabe bleibt die bisherige Auswahl erhalten. Ein ausdrücklich angeforderter Modus darf nur von einem dafür geeigneten Worker übernommen werden. Fehlt das Modell, Auftrag erkennbar offenlassen oder vor Annahme mit konkretem Grund ablehnen. Kein stiller Austausch. Bei deaktiviertem Adapter bleiben Bestandsaufträge nutzbar.
- Keine ausführbaren Workflows oder lokalen Dateipfade aus Aufträgen annehmen. Bestehende Medienrollen, Größenlimits, Herkunft, Wiederholschutz und geschützte Ablage erhalten. `tools/worker/README.md` und `data/_authoring/README.md` um Auswahl, Grenzen, Beispiel und Rückkehr zum bisherigen Zustand ergänzen.
- An einem autorisierten Laborauftrag den Weg von der MCP-Auswahl über Auftragsannahme und lokale Verarbeitung bis zur abspielbaren Datei mit korrekter Herkunft nachweisen. Zusätzlich alten Auftrag ohne Modellwahl und fehlende Modellgewichte prüfen. Ein erfolgreicher isolierter Versuch ersetzt diesen Integrationsnachweis nicht.
