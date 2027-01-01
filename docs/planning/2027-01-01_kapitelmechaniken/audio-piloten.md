# Phase 8 · Audio-Piloten und direkte Worker-Integration

Die vier Modellversuche aus dem [Audiovergleich](phase-8-musik.md) laufen einzeln vor der Umsetzung der Musiksteuerung. **Jeder erfolgreiche Pilot fügt vor seinem Abschluss unmittelbar hinter sich eine eigene Station zur Integration in den Desktop-Worker ein.** Diese Station führt die Integration durch. Bei offenem oder negativem Ergebnis bleibt die Reihenfolge unverändert. Die Kapitelmechaniken laufen unabhängig von den Modellversuchen im Browser.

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
- Besteht nur ein Teil, enthält die Folgestation nur die nachgewiesenen Betriebsarten. Fehlende Voraussetzungen benennen. Ein offener oder negativer Pilot lässt die übrigen Piloten und die Bühnensteuerung mit den bisherigen Modellen weiterlaufen.

## Direkt nach dem erfolgreichen Pilot

1. Vor dem Abschluss des Piloten die aktuelle Umsetzung über `implementation_get(details: true)` lesen. Richtige Umsetzung, laufende Phase 8, eigenen Stationsnamen und Folgeaufträge abgleichen. Als eindeutigen Namen `Worker-Integration <Modellname>` mit exakt dem Modellnamen aus der Tabelle verwenden. Vorhandene oder bereits erledigte Integration nicht doppelt anlegen.
2. Mit `implementation_set_phases` die begonnene Phase 8 an erster Stelle übergeben. Ihre Liste enthält ausschließlich die noch nicht gestarteten Stationen. Die neue Integration an den Anfang dieser Liste setzen, anschließend alle bisherigen offenen Stationen in unveränderter Reihenfolge. Sämtliche späteren Phasen mit ihren vollständigen Aufträgen, Stufen und Einstellungen erhalten. Laufende und abgeschlossene Stationen werden vom Verwalter erhalten. Unmittelbar vor dem Schreiben Änderungen an der Reihenfolge nochmals abgleichen.
3. Neue Station mit Stufe `standard`, Skill `implement` und dem unten genannten Auftrag eintragen. Modellname, erfolgreiche Betriebsarten und Fundstelle des Pilotberichts im Auftrag konkret einsetzen. Keine zweite Umsetzung anlegen. Über `implementation_get(details: true)` bestätigen, dass die Integration genau einmal direkt nach dem Pilot steht und keine offenen Aufträge verloren gingen. Erst danach den erfolgreichen Piloten abschließen. Bei Fehler anhand des aktuellen Standes korrigieren, einen nicht eingetragenen Folgeauftrag ausdrücklich als offen melden.
4. Ergebnis und Stationsname im Bericht verknüpfen. Bei späterer Wiederaufnahme eines offenen Versuchs gilt dieselbe Prüfung. Die abschließende Phase 9 gleicht alle erfolgreichen Piloten mit den tatsächlich ausgeführten Integrationen ab.

## Auftrag der Folgestation

> Integriere das im Stationsnamen genannte Modell für die im Pilotbericht bestätigten Betriebsarten gemäß `docs/planning/2027-01-01_kapitelmechaniken/audio-piloten.md` als wählbare Option in den bestehenden Desktop-Worker. Übernimm den erprobten Ablauf, aktualisiere Auftragsprüfung, MCP-Auswahl, Fähigkeiten, Dokumentation und Fehlerbehandlung. Belege die vollständige Verarbeitung eines freigegebenen Laborauftrags, die sichere Behandlung eines fehlenden Modells und den unveränderten bisherigen Standardpfad. Keine Veröffentlichung und kein automatischer Standardwechsel.

## Umsetzung und Abnahme der Integration

- `tools/worker/worker.mjs` behält Auftragsannahme und Statusmeldungen. Musik und Geräusche nutzen die gemeinsamen Prüfungen, Aufbereitung und Ausgabe in `tools/worker/audio.mjs` mit getrennten Modelladaptern. `loop.mjs` nur für ausdrücklich vorgesehene Schleifen verwenden. Für Sprache `speech-routes.mjs`, `speech-capabilities.mjs` und `backend/src/Authoring/SpeechVoices.php` erweitern. Keine neue Fähigkeit für ungeprüfte Stimmen oder Lautaufnahmen ableiten.
- `backend/src/Authoring/{AudioJobs,Jobs}.php`, `backend/src/Mcp/{AuthorTools,WorkerTools,ContentSchemaCatalog}.php` und `backend/src/Development/WorkerTelemetry.php` aufeinander abstimmen. Über MCP nur geprüfte Modell- und Moduskennungen anbieten. Ohne Modellangabe bleibt die bisherige Auswahl erhalten. Ein ausdrücklich angeforderter Modus darf nur von einem dafür geeigneten Worker übernommen werden. Fehlt das Modell, Auftrag erkennbar offenlassen oder vor Annahme mit konkretem Grund ablehnen. Kein stiller Austausch. Bei deaktiviertem Adapter bleiben Bestandsaufträge nutzbar.
- Keine ausführbaren Workflows oder lokalen Dateipfade aus Aufträgen annehmen. Bestehende Medienrollen, Größenlimits, Herkunft, Wiederholschutz und geschützte Ablage erhalten. `tools/worker/README.md` und `data/_authoring/README.md` um Auswahl, Grenzen, Beispiel und Rückkehr zum bisherigen Zustand ergänzen.
- An einem autorisierten Laborauftrag den Weg von der MCP-Auswahl über Auftragsannahme und lokale Verarbeitung bis zur abspielbaren Datei mit korrekter Herkunft nachweisen. Zusätzlich alten Auftrag ohne Modellwahl und fehlende Modellgewichte prüfen. Ein erfolgreicher isolierter Versuch ersetzt diesen Integrationsnachweis nicht.
