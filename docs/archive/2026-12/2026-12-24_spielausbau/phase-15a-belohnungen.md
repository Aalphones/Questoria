# Phase 15a · Sterne, Sammelziele und Figurenjubel

Am 25.12.2026 ergänzt. Nach dem Klang und vor dem Baukasten umsetzen. Diese Phase liefert die gemeinsamen Funktionen für das Nachtatelier, Numeria und Lexoria. Keine Abfrage auf Welt-, Figuren- oder Missionsnamen. Die vorhandene Vergabe bleibt die einzige Stelle, die Gewinne und Bestwerte bucht.

## Kontext

[Spielausbau](README.md), [Nachtatelier](../../../planning/2026-12-22_nachtatelier-kapitel-1/README.md#belohnungen-und-versteckte-szenen), [Autorenregeln](../../../../data/_authoring/README.md#sterne-fortschritt-und-sammelziele) und [Medienvorgaben](../../../../data/_authoring/ASSET_REQUIREMENTS.md#erfolgsanimationen-und-easter-eggs). A, B und T wie im Spielausbau. Stand bei der Planung siehe A/services/{star.rules,mission-result,reward.rules,climb.rules,achievement.rules}.ts und A/features/{episode,events/platformer,result,map,collection}/. Die bisherigen Punkte einzelner Aufgaben und der Ergebnisbildschirm erfüllen die durchgehende Anzeige noch nicht.

## Umsetzung

- [x] **Autorenvertrag v2.** Im Missionsschema optionale Regeln für Sternmodus, Sammelziel, Feier und Entdeckung definieren. Voreinstellung bleibt die heutige Aufgabenwertung. Der Fundmodus ist nur für eine Mission mit genau einem Kletterlevel und zwei verschiedenen Knopfpositionen zulässig. Die Zuordnung kommt aus dem Level, unabhängig von der Sprache und dem Namen des Rohstoffs. Für eine Entdeckung eine eigene Position in Prozent der Ortskarte, zugänglichen Namen, Hinweisbild und Reaktion vorsehen. Freischaltung aus abgeschlossener Mission ableiten. Kein Skript aus dem Content ausführen.
- [x] **Medien.** Für Feier und Reaktion eine Folge freigestellter Figurenbilder mit Anzeigedauer, ruhigem Schlussbild, optionalem Geräusch und hörbarer Beschreibung unterstützen. Gemeinsame Folgen wiederverwenden. Pro Mission die gerade gespielte Figur und Varianten für Erstabschluss, Rekord, Wiederholung und Gebietsabschluss zuordnen. Optionaler Rückfall auf die Grundfolge. Server prüft Struktur, Bild-, Ton- und Inhaltsverweise, zulässige Rollen, Grenzen, fehlende Bilder und unmögliche Fundziele. Entwurf, Vorschau, Veröffentlichung, Manifest, MCP-Schemata und T/JSON_SCHEMA_REFERENCE.md gemeinsam nachziehen. Auswertung im Browser. Keine neue Spieler-API.
- [x] **Wertung.** In A/services/reward.rules.ts beim erfolgreichen Abschluss des Fundmodus den Grundstern plus die Zahl der verschiedenen bestätigten Knopfpositionen aus der Vereinigung früherer und neuer Funde bestimmen. A/services/climb.rules.ts trennt die Fundstellen anhand der Leveldaten von Zahnrädern. Bei vollem Lager zählt ein berührter Knopf für die Sterne, bleibt aber als Rohstoff erneut abholbar. Da bookedFinds nicht eingelagerte Funde auslässt, die gefundenen Sternpositionen je Mission getrennt von der Lagerbuchung im Spielstand erhalten. In A/services/savegame-codec.ts den bisherigen Stand ohne dieses Feld weiterhin laden, vorhandene bestätigte Knopfpositionen anhand der Leveldaten übernehmen. Keine Doppelbuchung bei späterer Abholung. Ausgeben und Produktion von Knöpfen ändern keine Sterne. Im Fundmodus zählen Torantworten weiterhin für die Aufgabenstatistik. Mit und ohne Tore bleibt die Sternwertung dort gleich.
- [x] **Aufgabenmodus.** A/services/star.rules.ts und die bisherige Bestwertregel beibehalten. In A/features/episode/event-type-map.ts zählen alle Tore eines Kletterevents zusammen als eine gewertete Aufgabe, ohne Tor zählt es null. Bei Missionen ohne Fundmodus und ohne Wertung keine Sterne anzeigen. Keine fiktiven Aufgaben für Dialoge oder Bewegung ergänzen.
- [x] **Fortschritt.** In A/features/episode/episode.html eine gemeinsame Leiste für Dialog, Aufgabe, Klettern und Vergabe einbinden. Im Aufgabenmodus Balken aus scoredCount und scoredTotal, im Fundmodus zwei Knöpfe und Ziel als drei Schritte. Bestwert in drei Sternplätzen und nächstes Sammelziel zeigen. Bei Wiederholung aktuelle Funde und bereits erreichte Sterne unterscheidbar halten. Hörbare Erklärung direkt am Symbol anbieten. Antworten, Sprungtasten und Pausenknopf bleiben frei. In A/features/map/ den Fortschritt der Hauptmissionen von freiwilligen Gassen trennen, Sterne pro Ort und insgesamt zeigen. Die Sammlung nennt den Fundort auch vor dem Gewinn.
- [x] **Auszeichnungen.** In A/services/achievement.rules.ts und den zugehörigen Typen, Auslösern, Hinweisen und Schema-Prüfungen die fünf Bedingungen des Nachtateliers unterstützen. Abschluss einer bestimmten Mission, alle Fäden eines bestimmten Levels in einem abgeschlossenen Lauf, alle Knopfpositionen der acht Level über mehrere Läufe, zehn verschiedene errichtete Gebäudetypen und vollständiger Kartensatz. Dafür die tatsächlichen Fadenfunde vor Lagerverlust, keine durch Produktion oder Boni veränderten Bestände verwenden. Beim Abschluss und beim Bauen auswerten. Bestehende Erfolge unverändert lassen. Medaillen mit Bild und Namen zusammen mit Karten und Erfolgen je einmal anzeigen.
- [x] **Feier.** In A/features/result/ nach erfolgreichem Speichern eine einzige Feier neben der ersten Auszeichnung oder dem Ergebnis zeigen. Vorrang haben Gebietsabschluss, Erstabschluss, verbesserter Bestwert, Wiederholung, in dieser Reihenfolge. Den alten Bestwert vor der Buchung erfassen. „Weiter“ ist sofort bedienbar, kein automatisches Weiterschalten. Sterne im Fundmodus auch bei null bewerteten Aufgaben zeigen. Szenenende, Doppeltipp und erneutes Öffnen vergeben nichts.
- [x] **Entdeckung.** In A/features/map/ je freigeschalteter Szene ein dezentes Motiv abseits der Ortsmarke anbieten. Eigene Schaltfläche für Touch und Tastatur, keine Zeitvorgabe. Beim Schließen Fokus zurückgeben. Wiederholen ohne Spielaktion, Zähler oder Lernereignis. Bewegungen und Töne beim Verlassen stoppen. Bei reduzierter Bewegung direkt das Schlussbild zeigen, stumm verständlich, ohne automatische Überlagerung von Sprache. Fehlt ein Medium, bleiben Ergebnis und Karte bedienbar.

## Abnahme vor Übergabe an Phase 16

- [x] Im Browser Aufgabenmodus und Fundmodus mit null, einem und zwei Toren unterscheiden. Torlose Standardmission weiterhin ohne Wertung. Mit Hilfe abschließen, zwei verschiedene Knöpfe über zwei Läufe, denselben zweimal, Lager voll, Ausgabe, erneutes Laden und schwächeren Lauf prüfen. Bestwert bleibt erhalten, keine doppelten Rohstoffe.
- [x] Gleichzeitig Karte, Medaille und Erfolg erhalten, trotzdem nur eine Feier. Überspringen, Wiederholen und die Entdeckung mit Tastatur und Touch bedienen. Ton aus, reduzierte Bewegung, ältere Welt und vorhandenen Spielstand prüfen. Keine Antwort oder Steuerung verdeckt. Keine Vergabe bei abgebrochenem Lauf.
- [x] Phase 16 erhält ein verwendbares Beispiel für beide Modi, Feier und Entdeckung. Auslieferung und Geräteprüfung erfolgen in Phase 17 mit deren bestehenden Freigaben.

## Report-Back

Abgeschlossen am 25.12.2026. Die Technik ist fertig, **Bilder und Klänge für Feiern und Entdeckungen bringt noch keine Welt mit**. Sie entstehen mit dem Nachtatelier.

**Gebaut:**

- Missionsfelder `star_mode`, `optional`, `collectible`, `celebration` und `discovery`, dazu Folgen als eigene Objektart `animation`. Der Server prüft sie in `MissionRewards.php`, `ClimbRules.php` und in der Vollprüfung, `upgrade_world` setzt auch Erfolge.
- Eine Leiste über Dialog, Aufgabe, Klettern und Vergabe mit Fortschritt, Bestwert, Sammelziel und vorlesbarer Erklärung.
- Fundmodus: ein Stern für die Tür, je einer für zwei Knöpfe über mehrere Läufe, auch bei vollem Lager.
- Karte mit Sternen je Ort und insgesamt, freiwillige Orte getrennt gezählt und gestrichelt, Entdeckungen mit eigener Schaltfläche und Dialog.
- Ergebnis mit Medaillen, Karten und Erfolgen einzeln und genau einer Feier. Fünf neue Bedingungen für Erfolge.
- Beispiel für beide Modi, Feier und Entdeckung in `data/_authoring/schemas/v2/mechanics.json` → `mission.examples.rewards`, dazu das Beispiel Signalhafen.

**Abweichungen und Festlegungen:**

- „Hörbar“ heißt vorlesbar: Die Leiste hat einen Vorlese-Knopf, aber keinen Ton je gelöster Aufgabe.
- Der Spielstand bekam zwei freiwillige Felder (berührte Knöpfe je Mission, Missionen mit allen Fäden) und behält seine Versionsnummer. Fehlen sie, zählen die eingelagerten Knöpfe, die im Level noch vorkommen.
- Fehlt die Gebietsfeier, gilt die für den Erstabschluss, sonst immer die Grundfolge.
- Kostenlose Wahrzeichen und die Zentrale zählen nicht für den Erfolg „zehn Gebäudetypen“.
- Eine freiwillige Mission wartet auf die letzte Hauptmission vor ihr in der Kartenreihenfolge, keine Hauptmission wartet auf sie.
- Nebenbei behoben: Auf schmalen Handys verdeckte der Knopf zur nächsten Mission auf der Karte den Knopf „Stadt“.

**Geprüft:** `tools/check.ps1` (Typecheck, Lint, Build, PHP-Lint) und `tools/m3/run.sh` sind grün. Mit den echten Browserregeln: Aufgabenmodus mit Hilfe, schwächerer Lauf, torlose Mission, null bis zwei Knöpfe, derselbe Knopf zweimal, volles Lager, Ausgabe und Nachholen, alter Spielstand, abgebrochener Lauf. Edge gegen nachgebildete API-Antworten: acht Abläufe mit Fotos, darunter Karte, Medaille und Erfolg gleichzeitig bei einer Feier, Entdeckung mit Touch und Tastatur, Ton aus, reduzierte Bewegung, fehlende Bilder, Querformat und eine ältere Welt. Für die Dach-Probe war das Level eingeebnet, damit das Skript die Tür erreicht. Lokale Autorenprüfung: drei Beispiele angenommen, acht verfälschte abgelehnt, ein Motiv zu nah an einer Ortsmarke mit Warnung gemeldet.

**Offen (Phase 17):** Spielstandabgleich gegen die ausgelieferte Spieler-API, echtes Touch-Gerät, Feier- und Szenengeräusche hören. Die Einzelheiten stehen in [FINDINGS](FINDINGS.md).
