# Phase 2 · Auswahl, Kombination und bestehende Interaktionen

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../../conventions/) · `frontend/src/app/services/variation.ts`, `features/episode/{episode,episode-run,event-type-map,resolve-event-config,star-rules}.ts`, `features/events/`, `models/content.types.ts` und `backend/src/Authoring/VariantRules.php`. Die Typentabelle und Guards bestätigen dialog, multiple_choice, text_input, image_search, reward, word_match, sorting, number_line und pokemon_catch. Die separate Liste bewerteter Events steuert Sterne und Fortschritt.

## Umsetzung

- [x] generate und compose über dieselbe Typentabelle und denselben Abschlussweg wie bestehende Events einbinden. Unsichtbare Schritte einmalig abschließen. Für generate optional Präsentation aus Phase 3 zulassen. Keine neue Dispatch-Logik im Gerüst.
- [x] Vor Auswahl Tags und IDs ein-/ausschließen, Metadaten typgleich auf Gleichheit, Ungleichheit und numerische Ordnung prüfen. Alle Regeln in all müssen zutreffen, in any mindestens eine. Gruppen gemeinsam per UND prüfen, Ausschlüsse haben Vorrang. Fehlende Filter lassen alle Elemente zu, leere Gruppen ablehnen.
- [x] random, weighted_random, sequential und shuffle mit Anzahl, Zurücklegen, optionalem Ausschluss des direkten Vorgängers und Quellen je Position anbieten. Ohne Zurücklegen je Pool innerhalb einer Ziehung keine ID doppelt. Shuffle verbraucht eine gespeicherte Permutation vor Neubeginn. Cursor, Restliste und Vorgänger je Generator und Quelle im Lauf sichern. Bestehenden Zufall mit Lauf-, Runden-, Schritt- und Positionsbezug nutzen.
- [x] Nur endliche positive Gewichte akzeptieren. Leere Quellen, fehlende Treffer, zu kleine Mengen und unmögliche Positionen vorab oder beim Auflösen melden. Bei überlappenden Positionsfiltern ohne Zurücklegen Restbelegung vor Ziehung auf Machbarkeit prüfen. Keine Wiederholungsversuche bis zum Zufallstreffer.
- [x] Typisierte Operationstabelle mit Feldwahl für concatenate, join mit Trennzeichen, sum, product, template, lookup und group anlegen. Nur endliche Zahlen rechnen. Lookup über geordnete Schlüssel oder kanonische Multimengen einschließlich Häufigkeit, mit eindeutigem Standardwert oder Fehler. Keine ausführbaren Formeln.
- [x] Nach Variantenwahl vor assertPlayableConfig dynamische Felder auflösen. Beide Wege für Inline- und referenzierte Events erfassen. Dialogzeilen, Fragen, options und correct_index, accepted_answers, Sortierkategorien und items, pairs und card_id unterstützen. Zahl für accepted_answers explizit als Text formatieren. Ergebnis mit completed, optional correct, attempts, answer und score bereitstellen. Ungeprüfte Bestätigung ohne Korrektheitswert oder Sternenbonus. Nur benötigte Ergebnisse bis zum Laufende halten.
- [x] Schemas, Guards, Katalog und Beispiele für jede Operation und die Interaktionsfelder nachziehen.

## Abnahmekriterien

- [x] Gleicher Seed und Zustand liefern dieselbe Folge. Filter, Gewichte, Erschöpfung, keine Wiederholung, ungültige Kombinationen und alle Operationen mit festen Daten nachvollziehen. Numerische Strings scheitern bei sum und product.
- [x] Alle sechs dynamisierten Eventtypen lesen Ergebnisse. Statische Events einschließlich der drei übrigen Typen bleiben spielbar. Eine Bestätigung kann keinen fachlichen Erfolg vortäuschen.

## Report-Back

**Stand** complete · Gesamtphase 7, lokal. Kein Push oder Deploy. Die beiden unsichtbaren Typen teilen sich `DataStep` und den gesicherten Schrittabschluss über `EpisodeRun`. Die optionale Darstellung von generate gehört zur anschließenden Rundenphase. Bis dahin wird keine sichtbare Präsentation im Schema angeboten.

**Auswahl.** Manuell in Node mit TypeScript aus dem Projekt ausgeführt. `draw` mit Eventseed 123, Schritt 2, Runden 0 bis 6, leerem Anfangszustand, je einem Zug und `avoid_previous:true`. Pool p in Reihenfolge a/b/c mit Werten 1/2/3, Gewichten 1/8/1, Metadatum n gleich 1/2/"3", Tag t nur bei a und b. Ergebnisse mit weitergereichtem Zustand nach JSON-Rundlauf

| Modus | Werte |
|---|---|
| random | 1312131 |
| weighted_random | 1212121 |
| sequential | 1231231 |
| shuffle | 3212313 |

Der Shuffle verbraucht alle drei IDs vor der nächsten Mischung. Beim Pool signale mit Tag richtung und ansonsten gleichen Parametern ergaben fünf Runden mit und ohne `encodeState`, JSON und `decodeState` jeweils Ost, Nord, Ost, Nord, Ost. Bei drei Plätzen ohne Zurücklegen lieferten die zulässigen Mengen abc/ab/a genau 3,2,1 und c/ab/ab genau 3,1,2. Der Abgleich reserviert zwingend benötigte IDs vor der Wahl. Mit Zurücklegen lieferte nur a dreimal 1 und sequential auf ab mit Vorgängersperre 1,2,1.

Tag t, Ausschluss a, all mit n ≥ 1 und any mit n = 2 ergaben 2. Abgewiesen wurden vier Plätze für drei IDs, a/a ohne Zurücklegen, leeres all, n als Text "3" bei ne mit Zahl 3 sowie Gewichte 0, −1, Infinity und NaN. Kein Raten bis zum Treffer.

**Kombination und Interaktionen.** Zweite Mission und Pool signale aus `data/_authoring/schemas/v2/content.schema.json` in Reihenfolge durch `resolveData` und `assertPlayableConfig` gegeben, jeweils mit Seed 123. concatenate ergab OstNord, join „Ost – Nord“, sum 90, product 180, template „Wie viel ist 0 + 90?“, ordered lookup 1 und group [90,180]. Multiset a,b,a traf a,a,b mit 7, a,b erhielt Standard 9. Doppelter Schlüssel, "1" als Zahl in sum und product sowie 1e308 × 2 scheiterten.

Quiz inline und als externe Basisvariante über `resolveEventConfig` ergab Ost/Nord, Index 1. Erster Tipp 0 und eine Korrektur lieferten completed true, correct false, attempts 2, answer 0, score 0. Die Texteingabe akzeptierte "90", separat wurde 1.75 zu "1,75". Sortieren übernahm beide Richtungen, das erste Wort der Paare war OstNord. Der Dialog zeigte zwei Versuche und die Karte wurde zu kompass aufgelöst. Die drei übrigen statischen Beispiele image_search, number_line und pokemon_catch bestanden die Guards. `recordOutcome` mit story ergab correct null, `starsForRun` null Sterne. Ein angefordertes correct bei Bestätigung scheiterte in PHP und beim Schreiben im Browsercode.

**Autorenprüfung.** Alle Beispiele mit PHP `DefinitionSchema::validate` gegen die V2-Definitionen geladen. `DraftGraph::dynamics` akzeptierte die Beispielmission inline und nach Auslagerung des Quiz. Die unbekannte Ausgabe in einer Poolfassung ergab undefined_value, das Lesen des eigenen Ergebnisses in einer Zahlenvorlage premature_read. Die feste Aufnahme an der dynamischen Dialogzeile ergab dynamic_audio.

**Prüfgrenze.** TypeScript ohne Ausgabe, Angular-Lint, Composer-Lint und Angular-Produktionsbuild erfolgreich. Bestehende Budgetwarnungen im Build. Die lokalen Belege prüfen Datenfluss, Guards, Speicherformat und Wertung. Browserbedienung und tatsächliches Neuladen folgen mit den Runden.
