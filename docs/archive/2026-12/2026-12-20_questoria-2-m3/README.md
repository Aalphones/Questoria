# Questoria 2 · M3 · Von der ersten Mission zur eigenen Basis

Freigegeben am 20.12.2026 zum [Masterplan §§ 6, 8, 9](../../../planning/QUESTORIA_2_MASTERPLAN.md). M2 ist ausgeliefert. Die bestehende Spielstandrevision wird weiterverwendet. Ziel ist eine auf questoria.info spielbare Welt, deren Story und Basis sich gegenseitig öffnen.

| Nr. | Ergebnis in Reihenfolge | Komplexität | Stand |
|---|---|---|---|
| 1 | [Spielstand und Versionsschutz](phase-1-speicher.md) | heikel | complete |
| 2 | [Offene Aktionen und Konflikte](phase-2-konflikte.md) | heikel | complete |
| 3 | [Lauf, Abschluss und Vergabe](phase-3-abschluss.md) | heikel | complete |
| 4 | [Basisregeln und Produktion](phase-4-wirtschaft.md) | heikel | complete |
| 5 | [Autorenkatalog und Auslieferung](phase-5-katalog.md) | heikel | complete |
| 6 | [Datenpools und Referenzen](../2026-12-18_m3-dynamische-spielmechaniken/phase-1-kontext.md) | heikel | complete |
| 7 | [Auswahl und Kombination](../2026-12-18_m3-dynamische-spielmechaniken/phase-2-auswahl.md) | heikel | complete |
| 8 | [Runden und Wiederaufnahme](../2026-12-18_m3-dynamische-spielmechaniken/phase-3-runden.md) | heikel | complete |
| 9 | [Dynamische Inhalte per MCP](../2026-12-18_m3-dynamische-spielmechaniken/phase-4-autoren.md) | heikel | complete |
| 10 | [Drei dynamische Missionen](../2026-12-18_m3-dynamische-spielmechaniken/phase-5-missionen.md) | standard | complete |
| 11 | [Dynamische Vergaben und Bildebenen](../2026-12-18_m3-dynamische-spielmechaniken/phase-6-erweiterungen.md) | standard | complete |
| 12 | [Story, Erreichbarkeit und Community](phase-12-progression.md) | heikel | complete |
| 13 | [Weltwechsel und Freischaltungen](phase-13-wechsel.md) | heikel | complete |
| 14 | [2D-Basis, Sammlung und Feedback](phase-14-basis.md) | standard | complete |
| 15 | [Zwei Basiswelten und ein Beitrag](phase-15-welten.md) | standard | complete |
| 16 | [Lokale Gesamtabnahme und Rückweg](phase-16-abnahme.md) | standard | complete |
| 17 | [Sicherung, Auslieferung und Live-Abnahme](phase-17-betrieb.md) | heikel | complete, Tablet, Ton und zwei Geräte ungeprüft |
| 18 | [Bereinigung und Abschluss](phase-18-abschlussbericht.md) | standard | complete |

## Kontrakt

Alle Phasen laufen nacheinander. 6–11 verwenden die sechs Originaldateien des [Teilplans](../2026-12-18_m3-dynamische-spielmechaniken/README.md) mit dessen lokaler Nummerierung 1–6. Beide Übersichten synchron halten. Dessen Abschluss ist lokal. Erst Phase 17 betrifft den Betrieb. M2-Bereinigung bleibt getrennt. Phasen lesen diese Datei, eigene Phase, offene [Befunde](FINDINGS.md), [Projektregeln](../../../../AGENTS.md), [Konventionen](../../../conventions/) und die jeweils genannten Quelldateien. A steht für `frontend/src/app/`, B für `backend/src/`, T für `data/_authoring/`. Geänderte Formate im selben Commit mit Schema, Beispielen, JSON_SCHEMA_REFERENCE.md und T/README.md dokumentieren, neue Module in [code-map.md](../../../code-map.md). Je Änderung einschlägige Prüfungen aus [testing.md](../../../conventions/testing.md), Ergebnisse samt Eingaben in Report-Back. Keine Testinfrastruktur.

### Festgelegte Entscheidungen

- Die Basis erhält ein 2D-Raster. Babylon und der Scene Host bleiben M4 vorbehalten. Produktion läuft auch bei Abwesenheit bis zum vollen Lager, ohne zeitliche Obergrenze. Volle Lager erzeugen keinen Vorrat im Hintergrund.
- Das Einzelspielermodell aus [ADR-031](../../../decisions/031-spielstandrevisionen.md) bleibt bestehen. PHP prüft Zugriff, Speicherformat, Release und Revision. Der Browser prüft Ziele, Kosten und Vergaben. Manipulierte Clients können eigene Bestände verändern. Ein belastbarer Erfolgsnachweis würde eine zweite, serverseitig verbindliche Regelauswertung erfordern.
- Bei Konflikten gültige Aktionen mit den Regeln des gebundenen Releases nachholen. Ein reiner Wechsel auf den Serverstand wäre einfacher, würde aber unabhängige lokale Züge verlieren. Nie Bestände, Quittungen oder Story-Erfolg einzeln zusammenkopieren.
- Abnahme lokal und auf questoria.info. Die Planfreigabe erlaubt weder Deploy noch Veröffentlichung, Löschung oder Wiederherstellung. Diese Schritte erhalten eigene Freigaben mit Ziel, IDs und Auswirkungen.

### Technische Festlegungen und Gründe

- Bestehendes Save-PUT mit `expected_revision,episode_id,node_id,state` und Antwort `savegame` bleibt erhalten. Bei Konflikt 409 und `current_revision`, GET vor erneutem Versuch. Für neue Stände `state.version=3` als Schreibschutz gegen alte Clients, darin `worldProgress.version=2`. Version 2 mit worldProgress 1 oder fehlendem Block beim Lesen normalisieren. Grenze 262144 UTF-8-Bytes nach Serverkodierung. Preview speichert nur in eigener Sitzung.
- WorldProgress enthält `releaseId,resources,items,blueprints,medals,cards,completedMissions,base,production,receipts,unlockedAreas,unlockedMissions`. Konten sind Mengen pro stabiler ID, Sammlungen und Freischaltungen eindeutige ID-Listen. `base.buildings[]` trägt id, buildingId, level, x, y. Produktion je Instanz mit lastSettledAtMs, remainderMs und ready. Laufdaten liegen ausschließlich in `state.run`. Erstabschluss hängt an Profil, Welt und episode_id über Releasegrenzen. Wiederholungen verwenden den gespeicherten Lauf. Auszahlungen und ihre Belege teilen sich einen Zustand und eine Revision.
- `reduce(state, action, rules) → {state, effects} | {error, path}` ist rein. Aktionen enthalten ID, Welt, Release, Basisrevision, Zeit und typisierte Eingaben. Geldwerte, Zielerfüllung und Effekte werden aus Regeln und Laufdaten abgeleitet. Effekte erst nach dauerhafter lokaler Ablage anzeigen, Synchronisationsstand kenntlich machen. Keine neuen Gameplay-Routen. PHP validiert Spielbarkeit nur beim Erstellen von Content.
- Schemaversion 1 bleibt lesbar. M3 nutzt Content und Mindest-Engine 2. `world.base_id` und `world.progression_id` verweisen gemeinsam auf weltbezogene Definitionen. Missionen tragen optionale `objectives[],first_clear_reward_ids[],repeat_reward_ids[]`. `reward` bleibt der vorhandene Objektname mit eindeutiger Unterscheidung zwischen Legacy-Event und neuem Paket. Kein zusätzlicher Eventtyp für den Missionsabschluss. Geschützte Weltantwort liefert `economy` als nach Art und ID indizierte Spieldaten. Autorenkanon bleibt privat.
- Story- und Basisregeln bleiben monotone Voraussetzungen. Nur additive Änderungen automatisch übernehmen. Laufende Missionen halten ihr Release. Die bisherige Rate gilt bis zum tatsächlichen Wechsel. Inkompatible Releases dürfen Spielstände weder leeren noch umdeuten.
- Abgrenzung gemäß Masterplan. Kein Handel, Echtzeitkampf, NPC-System, freies Drehen oder Pflichtlernen. Die alte Schätzung für M3 deckt die dynamischen Phasen und den Live-Aufwand nicht ab.

### Unsicherheiten vor Auslieferung

- 🟡 Zwei schreibende Geräte und verlorene Antworten. In Phase 16 denselben Abschluss mit unterbrochener PUT-Antwort und anschließendem konkurrierendem Bau verfolgen, jeweils GET, Revision, Quittung und Saldo vergleichen.
- 🟡 Speicherlast und Zeitrechnung. In Phase 16 die größte Beispielwelt mit langer Wiederholung anhand der echten SavegameValidator-Kodierung vermessen und extreme Zeitdifferenzen gegen die Lagergrenze rechnen.
- 🟡 Tablet und Hosting. In Phase 16 Fingerbedienung auf echter Hardware belegen, in Phase 17 beide Katalogversionen über das ausgelieferte MCP lesen. Fehlende Geräte oder Zugriffe als offene Abnahme ausweisen.

## Finale Abnahmekriterien

- [x] Zwei Profile starten unabhängig. In zwei Gebieten finanzieren vier verbundene Missionen mit drei Ressourcen, fünf Gebäudetypen, zwei HQ-Stufen und Produktion den Ausbau. Erste Mission gibt Material und Bauplan. Das nächste Gebiet verlangt Story und HQ. Medaille und Gegenstand sind sichtbar. Alte Missionen bleiben spielbar.
- [x] Bau, Bewegung, Ausbau, Einsammeln und Wiederholen halten Bestände nichtnegativ. Offline-Zeit bis zum Lagerlimit, Neustart, Konflikt, Timeout und Releasewechsel ergeben nachvollziehbare Salden ohne doppelte Vergabe oder stillen Verlust. Altwelten und bisherige Spielstände bleiben nutzbar.
- [x] Ein Agent erstellt über MCP eine zweite spielbare Konfiguration, tauscht Gebäude-, Medaillen- und Belohnungsmedien und ergänzt als Beitrag eine Anschlussmission. Sackgassen und neue Community-Releases ohne Basisvertrag werden abgewiesen. Bestehende Releases bleiben zugänglich. — Das getauschte Belohnungsbild zeigt das Spiel noch nicht an.
- [x] Fantasienamen lesen, Rechenschatz und Farbenlabor funktionieren allein über Content. Fortsetzen bewahrt Ziehung und Ergebnis. Dynamische Vergaben und Bildebenen sind nach der Pflichtabnahme belegt.
- [ ] Touch am Tablet, Telefon, Tastatur, reduzierte Bewegung, Ton und Vorlesen sind nachvollziehbar belegt. Lokale und produktive Befunde, Sicherung, Rückweg und Verbleib der Probedaten sind getrennt dokumentiert. Keine ungeprüfte Pflicht als erledigt markieren. — Offen: Tablet, Ton und Vorlesen, am 24.12.2026 von Sascha als ungeprüft abgenommen.

## Summary

M3 ist seit dem 22.12.2026 auf questoria.info. Belege je Fall: [Abnahme und Rückweg](../../../operations/m3.md).

**Ausgeliefert.** Spielstände mit Konfliktbehandlung ohne Doppelbuchung ([ADR-034](../../../decisions/034-spielstand-und-konflikte.md), [ADR-035](../../../decisions/035-missionsergebnis-und-vergabe.md)), 2D-Basis mit Produktion ([ADR-036](../../../decisions/036-basis-und-produktion.md)), Autorenkatalog v2 per MCP ([ADR-037](../../../decisions/037-katalog-und-spielerprojektion.md)), dynamische Missionen ([ADR-038](../../../decisions/038-datenpools-und-dynamische-felder.md), [ADR-039](../../../decisions/039-durchrechnung-und-vergabestellen.md)), Vergaben aus Auswahl und Bildebenen ([ADR-040](../../../decisions/040-dynamische-vergaben-und-bildebenen.md)), Freischaltungen und Community-Vertrag ([ADR-041](../../../decisions/041-erreichbarkeit-und-community-vertrag.md)).

**Manuell belegt.** Auf dem Server in Chrome: zwei Profile mit Pflichtweg, Konflikte, Offline-Zeit, Releasewechsel, Beitrag, Medienwechsel, dynamische Beispiele, Tastatur, reduzierte Bewegung, Sicherung und Rückweg. Telefon und Tablet nur als emulierte Größe, auf dem echten Telefon Saschas Gerätetest vom 22.12.2026.

**Einschränkungen.** Von Sascha am 24.12.2026 als ungeprüft abgenommen: echtes Tablet, Ton und Vorlesen, zwei echte Geräte am selben Spielstand. Das Belohnungsbild wird nicht angezeigt. Gebäudenamen sind im Raster abgeschnitten. Das alte Programm darf nie allein zurückgespielt werden.

**Probedaten.** Am 24.12.2026 vom Server entfernt ([Bericht](phase-18-abschlussbericht.md#report-back)).

**Restarbeiten.** Unter Follow-ups.

## Files touched

`frontend/src/app/` (Spielstand, Basis, Sammlung, Events, Regeln), `backend/src/` (`Authoring/`, `Mcp/`, Migration 038), `data/_authoring/` (Schema v2, Beispiele, Toolkit), `tools/m3/`, `tools/testdb/`, `docs/decisions/034`–`041`, `docs/code-map.md`, `docs/operations/m3.md`.

## Commits

Auf `master`: `git log e41a7c6..e2e201c` (Phasen 1–17), ab `9cf8e09` Phase 18.

## Deviations from plan

- Abnahme und Auslieferung in Phase 16 auf questoria.info statt lokal, auf Saschas Anweisung. Ausgeliefert wurde dabei ohne vorherige Sicherung, Phase 17 hat Sicherung und Rückweg nachgeholt.
- Geräte- und Tonprüfung nicht erbracht (Entscheidung vom 24.12.2026), die betroffenen finalen Kriterien bleiben ohne Haken.
- Zwischen Phase 17 und 18 lief das [Probestück](../../../planning/2026-12-22_probestueck/README.md) P1–P4b.

## Follow-ups

- Belohnungsbild in der Ergebnisansicht anzeigen.
- Basisraster und Gebäudenamen: [Neuplanung der Oberfläche](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md).
- `frontend/src/app/services/legacy-save-import.ts` entfernen, sobald kein Gerät mehr einen Tab oder Puffer von vor M3 haben kann.
- Obergrenze für die Sendebelege im Spielstand entscheiden (Grenze nach rund 930 Missionsläufen, dann rund 256 KB je Speichern).
- Ungeprüft: Tablet, Safari, zwei Geräte, Ton, Vorlesen, Geräteschlaf, Sitzungswechsel in dynamischer Mission, lange Texteingaben mit Konflikthistorie, gesperrtes Gebiet samt Hinweis und Zurück-Link, Vorschau mit eigenem Fortschritt, Basis mit Screenreader, Ton aus und fehlenden Bildern, Bildstapel im Querformat.
- Einmal beobachtet: erste Dialogzeile doppelt gesprochen; bei 1280 × 800 kann ein Ort unter der Infokarte liegen.
- Die Korrektur am Schema-Prüfer (`9cf8e09`) ist noch nicht ausgeliefert, sie geht mit dem nächsten Backend-Deploy mit.
