# 6 · Schutzaufgabe und freiwillige Entdeckungen

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [Kapitel](kapitel.md). `attention/attention.rules.ts` kennt Reizfilter, Reaktion und Folgen mit gestaffeltem Auftauchen. `pokemon_catch` bildet Würfe ab. Der direkte Schutz hat kein Wurfziel. `multiple-choice/multiple-choice.ts:finish` verlangt heute eine gelöste Frage. `features/collection/` und `features/collection/artwork-gallery/` bieten bestehende Zugänge zu den Sammelobjekten.

## Umsetzung

- [ ] [Gemeinsame Kerne und MCP-Vertrag](kerne-und-mcp.md) anwenden. Bedrohungen und Zielwahl mit vorhandenem Eingabe- und Bühnenkern verbinden. Eine gemeinsame Entdeckungslogik aus verschiedenen Ereignissen aufrufen.

- [ ] In `LogicAttentionRules.php` und `attention/attention.rules.ts` einen abgegrenzten `mode: protect` ergänzen. Konfiguration mit geschützter Figur, Bodenpfad, Endpunkt, Bedrohungswellen, Startpositionen, Annäherungszeiten, ankündigendem Signal, Trefferradius und sicheren Zwischenpunkten. Keine Wurfphysik. In `attention.ts/.html/.scss` scrollt die Kamera mit dem Ziel am unteren Bildrand. Bedrohungen nähern sich von oben und drehen bei Treffer sichtbar ab.
- [ ] Eingabe und Anzeige auf dieselben Weltpositionen und Touchflächen beziehen. Bedrohlichste freie Figur zunächst markieren, Zeit bis zum Kontakt entscheidet, dann stabile ID. Manuelle Auswahl halten, solange gültig. Ein Tastendruck wirkt einmal. Keine überlappenden Pflichtziele oder Angriffe aus dem unsichtbaren Rand. Assistenz bremst Annäherung. Kontakt zeigt eine Schutzreaktion und startet nur die aktuelle Welle neu. Aktive Spielzeit, Welle und abgewehrte IDs als begrenzten Zwischenstand im Lauf sichern. Am Meer einmalig automatisch abschließen. Erst diese kurze Probe zeigen.
- [ ] In `multiple-choice` optional `discovery` mit Kategorie, stabiler Eintrags-ID, Quellenbeleg, richtiger Auflösung, Erklärung pro Antwort und optionalen Sprachmedien ergänzen. Kategorien Handlung, Hintergrund, Herstellung, Figuren, Musik und reales Wissen. Mehrfachwahl erklärt die gewählte Kombination über die einzelnen Antworten. Bei falscher Wahl nachvollziehbar auflösen und ohne Wiederholungszwang weiter. Überspringen verfügbar. `kind: story` für diese unbewertete Variante. Kein erfundener richtiger Versuch und keine zusätzliche Bewertung in `features/episode/learning-tracker.ts`. Reguläre bewertete Fragen unverändert.
- [ ] `image-search`, `dialog`, `interaction-scene` und `reveal` mit einem optionalen Entdeckungsverweis an Fund, Zeile, erfüllter Handlung oder Enthüllung verbinden. Gleiche Karte für Antwort und spätere Ansicht. Hintergrundwissen außerhalb der Figurenrede zeigen. Richtwerte M zwei bis drei und R/V eins bis drei Gelegenheiten je Level, ohne Quoten. In ungestörten Szenen erst danach anbieten.
- [ ] Optionale Einträge mit Autorendaten im Weltkatalog und nur freigeschalteten IDs im Profil. In `models/world-progress.types.ts`, `services/{savegame-codec,world-actions,reward.rules}.ts` und `backend/src/Validators/SavegameValidator.php` eine begrenzte Menge für tatsächlich entdeckte IDs ergänzen. Nur bekanntes Ereignis der aktuellen Mission darf beim bestätigten Schritt freischalten. Duplikate zusammenführen. Beim Releasewechsel nur weiter gültige IDs anzeigen. Vor Freischaltung keine Titel, Bilder und späteren Identitäten in der Oberfläche.
- [ ] In `features/collection/collection.{ts,html,scss}` nach Kapitel und Kategorie filtern, aus dem RPG-Hub als Grimoire und dem Abenteuer als Skizzenbuch erreichbar. Freiwilliges Wiederholen vergibt nichts. Zivile Begegnung und Kampffigur getrennt. Erinnerungsstücke über bestehende Erstbelohnungen mit bereitgestellten Kartenbildern. Optionaler Einstieg über ein freigeschaltetes Gebäude in `features/city/build-info/` öffnet dieselbe Ansicht gefiltert nach Kapitel. Ohne Bau bleibt der normale Zugang erhalten. Autorenbeispiele für Fund, Auflösung, Schutz und Archiv ergänzen.

## Abnahmekriterien

- Die beiden Varianten aus [Phase 6 der MCP-Abnahme](kerne-und-mcp.md#abnahme-je-station) verwenden dieselbe Kernfunktion. Die zweite Variante lässt sich ausschließlich über die dokumentierten Daten verändern und in der Vorschau prüfen.

- V02 lässt sich vollständig per direktem Tipp und über Fokussteuerung abschließen. Pause friert alle Abstände ein. Wiederaufnahme am Wellenanfang bietet dieselbe Vorwarnung. Die übrigen Aufmerksamkeitsmodi bleiben unverändert.
- In allen drei Kapiteln führen falsche, richtige und übersprungene Zusatzfragen zur nächsten Szene. Die Antwort erklärt den Zusammenhang. Ein bewusst übersprungener unentdeckter Fund wird nicht als entdeckt verbucht. Ohne Quiz und ohne Archivbesuch bleibt die Kampagne vollständig spielbar.

## Report-Back
