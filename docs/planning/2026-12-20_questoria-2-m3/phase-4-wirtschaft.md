# Phase 4 · Basisregeln und Produktion

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · Masterplan § 6, A/services/{world-actions,mission-result,reward.rules}.ts und A/models/world-progress.types.ts. Die Basis ist unabhängig vom Renderer. Vorhandene Konten bleiben weltgebunden.

## Umsetzung

- [ ] ADR-036 für Raster, Lager und Zeit statt Hintergrundberechnung anlegen. A/services/economy.rules.ts implementiert build(buildingId,x,y), upgrade(id), move_building(id,x,y), collect(id) sowie die gemeinsame Abrechnung für complete_mission. Bau-ID aus Aktion ableiten. Ganzzahlige Koordinaten ab links oben, Rechteck aus Breite und Höhe, keine Drehung. Grenzen, freie Zellen, Bauplan, Voraussetzungen, Höchstzahl, Stufe und Kosten gemeinsam prüfen. Bei Bewegung eigene Zellen ausnehmen. Das einzige HQ steht von Beginn an und bestimmt das Basislevel.
- [ ] Nur sichere nichtnegative Ganzzahlen speichern. Kostenlisten nach ID aggregieren, vor Abzug vollständig prüfen. Gebäude sofort fertigstellen, Feedback blockiert den Ablauf nicht. Geschlossene Effekte v1 für Lagerzuwachs und ein passives Rezept je Stufe mit resource_id, units und period_ms. Keine laufenden Rohstoffkosten. Keine rückwirkenden Kosten. Lagergrenzen pro Ressource aus Grundwert plus Gebäudeboni.
- [ ] In A/services/production.rules.ts settle(nowMs) mit effektiver Zeit max(letzter Zeitpunkt, jetzt) pro Quelle. Vergangene Zeit plus Rest in ganze Perioden teilen. Vor Multiplikation auf freien Platz begrenzen, Zwischenwerte bei Bedarf BigInt. In stabiler Instanzreihenfolge ready reservieren. Frei = Kapazität minus Bestand minus alle Reservierungen. Am Limit Rest verwerfen und Zeitanker fortschreiben. collect verschiebt ready in Bestand. Vor jeder Mutation und jedem Wechsel mit alten Werten abrechnen. Bei Rezeptwechsel alte Reservierung vorher einlagern und Bruchteil verwerfen. Keine Produktion vor Bauzeitpunkt.
- [ ] Missionsmaterial bis zur Kapazität buchen, Überschuss ausdrücklich als „Lager voll“ im Ergebnis ausweisen. Einmalige Schlüssel, Medaillen und Baupläne bleiben erhalten. Pflichtmengen müssen erneut beschaffbar sein. Zeit aus synchronisierter Serverzeit beim Laden plus monotoner Sitzungsdauer, offline Gerätezeit mit Rücklaufsperre. Nur für Anzeige projizieren. Bei Rückkehr und Änderungen speichern, kein Gebäudetimer.

## Abnahmekriterien

- [ ] Bei Kapazität 10, Bestand 2, Rate 2 je Minute ergeben 90 Sekunden 2 bereit und 30 Sekunden Rest. Nach mehreren Tagen sind 8 bereit. Direkt nach Einsammeln und Ausgeben entsteht kein rückwirkender Ertrag.
- [ ] Belegtes Feld, fehlende Mittel, ungültige Stufe und Überlauf ändern nichts. Ausbau nach einer Minute vergütet diese nach altem Satz. Rückwärts gestellte Uhr erzeugt keine zweite Periode.

## Report-Back
