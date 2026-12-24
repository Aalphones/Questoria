# Phase 4 · Basisregeln und Produktion

Stand: complete · lokal am 21.12.2026

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · Masterplan § 6, A/services/{world-actions,mission-result,reward.rules}.ts und A/models/world-progress.types.ts. Die Basis ist unabhängig vom Renderer. Vorhandene Konten bleiben weltgebunden.

## Umsetzung

- [x] ADR-036 für Raster, Lager und Zeit statt Hintergrundberechnung anlegen. A/services/economy.rules.ts implementiert build(buildingId,x,y), upgrade(id), move_building(id,x,y), collect(id) sowie die gemeinsame Abrechnung für complete_mission. Bau-ID aus Aktion ableiten. Ganzzahlige Koordinaten ab links oben, Rechteck aus Breite und Höhe, keine Drehung. Grenzen, freie Zellen, Bauplan, Voraussetzungen, Höchstzahl, Stufe und Kosten gemeinsam prüfen. Bei Bewegung eigene Zellen ausnehmen. Das einzige HQ steht von Beginn an und bestimmt das Basislevel.
- [x] Nur sichere nichtnegative Ganzzahlen speichern. Kostenlisten nach ID aggregieren, vor Abzug vollständig prüfen. Gebäude sofort fertigstellen, Feedback blockiert den Ablauf nicht. Geschlossene Effekte v1 für Lagerzuwachs und ein passives Rezept je Stufe mit resource_id, units und period_ms. Keine laufenden Rohstoffkosten. Keine rückwirkenden Kosten. Lagergrenzen pro Ressource aus Grundwert plus Gebäudeboni.
- [x] In A/services/production.rules.ts settle(nowMs) mit effektiver Zeit max(letzter Zeitpunkt, jetzt) pro Quelle. Vergangene Zeit plus Rest in ganze Perioden teilen. Vor Multiplikation auf freien Platz begrenzen, Zwischenwerte bei Bedarf BigInt. In stabiler Instanzreihenfolge ready reservieren. Frei = Kapazität minus Bestand minus alle Reservierungen. Am Limit Rest verwerfen und Zeitanker fortschreiben. collect verschiebt ready in Bestand. Vor jeder Mutation und jedem Wechsel mit alten Werten abrechnen. Bei Rezeptwechsel alte Reservierung vorher einlagern und Bruchteil verwerfen. Keine Produktion vor Bauzeitpunkt.
- [x] Missionsmaterial bis zur Kapazität buchen, Überschuss ausdrücklich als „Lager voll“ im Ergebnis ausweisen. Einmalige Schlüssel, Medaillen und Baupläne bleiben erhalten. Pflichtmengen müssen erneut beschaffbar sein. Zeit aus synchronisierter Serverzeit beim Laden plus monotoner Sitzungsdauer, offline Gerätezeit mit Rücklaufsperre. Nur für Anzeige projizieren. Bei Rückkehr und Änderungen speichern, kein Gebäudetimer.

## Abnahmekriterien

- [x] Bei Kapazität 10, Bestand 2, Rate 2 je Minute ergeben 90 Sekunden 2 bereit und 30 Sekunden Rest. Nach mehreren Tagen sind 8 bereit. Direkt nach Einsammeln und Ausgeben entsteht kein rückwirkender Ertrag.
- [x] Belegtes Feld, fehlende Mittel, ungültige Stufe und Überlauf ändern nichts. Ausbau nach einer Minute vergütet diese nach altem Satz. Rückwärts gestellte Uhr erzeugt keine zweite Periode.

## Report-Back

Die folgenden lokalen Rechenbeispiele liefen mit dem echten Reducer, Spielstand-Codec und Konfliktabgleich in Node. Die Regeln kamen aus dem Speicher. [ADR-036](../../../decisions/036-basis-und-produktion.md) beschreibt die Entscheidungen. Kein Push oder Deploy.

- Auf 8 × 5 Feldern startete ein HQ bei (0, 0). Eine Mine mit 2 × 2 Feldern bei (2, 0) erhielt die Zug-ID m und den Bauzeitpunkt 10 000 ms. Eine zweite Mine bei (3, 1) scheiterte mit `occupied`, bei (7, 0) mit `bounds`. Verschieben der ersten auf (3, 0) gelang. Fehlender Bauplan und geforderte HQ-Stufe 2 bei Stufe 1 ergaben jeweils `requirement`.
- Limit 10 Holz, Bestand 2, Rate 2 je 60 000 ms. Bei 100 000 ms waren 2 bereit und 30 000 ms übrig. Rücksprung auf 40 000 ms ließ Anker, Menge und Rest gleich. Nach JSON-Rundlauf durch `decodeState` und fünf Tagen waren 8 bereit und 0 ms übrig. Auch bei 9 007 199 254 740 991 ms blieben es 8. Zwei gleichzeitig gebaute Quellen m und a reservierten nach drei Minuten in ID-Reihenfolge 6 für a und 2 für m.
- Einsammeln ergab 10. Das HQ kostete 1 + 2 Holz und ließ 7 übrig. Nach 59 Sekunden war nichts bereit, nach 60 Sekunden waren es 2. Mit Lagerboni 4 + 2 waren nach zehn Minuten 9 bereit bei 7 Bestand und Limit 16.
- Derselbe Preis bei Bestand 2 ergab `funds`, ein weiterer HQ-Ausbau `limit`, Stufe 0 und Kosten 9 007 199 254 740 991 + 1 jeweils `invalid`. Die Ablehnungen lieferten keinen Folgestand. Der Ausgangsstand behielt 2 Holz und den Anker 10 000 ms. Ein konkurrierender Ausbau mit erwarteter Stufe 1 gegen Stufe 2 und anschließendes Einsammeln ergaben `level` und `dependent`.
- Ausbau nach einer Minute von 2 auf 4 je Minute lagerte zuerst 2 ein, Bestand 4. Nach einer weiteren Minute waren 4 bereit. Beim Releasewechsel nach 90 Sekunden auf Rate 5 gingen die alten 2 ins Lager, der Rest verfiel und nach 60 Sekunden waren 5 bereit.
- Erstbonus 12 bei 2 Bestand und 2 reserviert ergab +6 und „Lager voll · holz: 6 nicht eingelagert“. Schlüssel, Bauplan und Medaille kamen an. Nach dem HQ-Kauf lieferte die Wiederholung die ausgegebenen 3 erneut.
- `tsc --noEmit -p tsconfig.app.json`, `npm run lint` und `npm run build` endeten mit Exit 0. Der Angular-Build lief wegen gesperrter übergeordneter Verzeichnisse außerhalb der Sandbox und meldete SCSS-Budgetwarnungen. Serveruhr und Tab-Rückkehr sind im Code angebunden. Browserprüfung mit echtem Katalog folgt in Phase 16.
