# Phase 2 · Auswahl, Kombination und bestehende Interaktionen

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../conventions/) · `frontend/src/app/services/variation.ts`, `features/episode/{episode,episode-run,event-type-map,resolve-event-config,star-rules}.ts`, `features/events/`, `models/content.types.ts` und `backend/src/Authoring/VariantRules.php`. Die Typentabelle und Guards bestätigen dialog, multiple_choice, text_input, image_search, reward, word_match, sorting, number_line und pokemon_catch. Die separate Liste bewerteter Events steuert Sterne und Fortschritt.

## Umsetzung

- [ ] generate und compose über dieselbe Typentabelle und denselben Abschlussweg wie bestehende Events einbinden. Unsichtbare Schritte einmalig abschließen. Für generate optional Präsentation aus Phase 3 zulassen. Keine neue Dispatch-Logik im Gerüst.
- [ ] Vor Auswahl Tags und IDs ein-/ausschließen, Metadaten typgleich auf Gleichheit, Ungleichheit und numerische Ordnung prüfen. Alle Regeln in all müssen zutreffen, in any mindestens eine. Gruppen gemeinsam per UND prüfen, Ausschlüsse haben Vorrang. Fehlende Filter lassen alle Elemente zu, leere Gruppen ablehnen.
- [ ] random, weighted_random, sequential und shuffle mit Anzahl, Zurücklegen, optionalem Ausschluss des direkten Vorgängers und Quellen je Position anbieten. Ohne Zurücklegen je Pool innerhalb einer Ziehung keine ID doppelt. Shuffle verbraucht eine gespeicherte Permutation vor Neubeginn. Cursor, Restliste und Vorgänger je Generator und Quelle im Lauf sichern. Bestehenden Zufall mit Lauf-, Runden-, Schritt- und Positionsbezug nutzen.
- [ ] Nur endliche positive Gewichte akzeptieren. Leere Quellen, fehlende Treffer, zu kleine Mengen und unmögliche Positionen vorab oder beim Auflösen melden. Bei überlappenden Positionsfiltern ohne Zurücklegen Restbelegung vor Ziehung auf Machbarkeit prüfen. Keine Wiederholungsversuche bis zum Zufallstreffer.
- [ ] Typisierte Operationstabelle mit Feldwahl für concatenate, join mit Trennzeichen, sum, product, template, lookup und group anlegen. Nur endliche Zahlen rechnen. Lookup über geordnete Schlüssel oder kanonische Multimengen einschließlich Häufigkeit, mit eindeutigem Standardwert oder Fehler. Keine ausführbaren Formeln.
- [ ] Nach Variantenwahl vor assertPlayableConfig dynamische Felder auflösen. Beide Wege für Inline- und referenzierte Events erfassen. Dialogzeilen, Fragen, options und correct_index, accepted_answers, Sortierkategorien und items, pairs und card_id unterstützen. Zahl für accepted_answers explizit als Text formatieren. Ergebnis mit completed, optional correct, attempts, answer und score bereitstellen. Ungeprüfte Bestätigung ohne Korrektheitswert oder Sternenbonus. Nur benötigte Ergebnisse bis zum Laufende halten.
- [ ] Schemas, Guards, Katalog und Beispiele für jede Operation und die Interaktionsfelder nachziehen.

## Abnahmekriterien

- [ ] Gleicher Seed und Zustand liefern dieselbe Folge. Filter, Gewichte, Erschöpfung, keine Wiederholung, ungültige Kombinationen und alle Operationen mit festen Daten nachvollziehen. Numerische Strings scheitern bei sum und product.
- [ ] Alle sechs dynamisierten Eventtypen lesen Ergebnisse. Statische Events einschließlich der drei übrigen Typen bleiben spielbar. Eine Bestätigung kann keinen fachlichen Erfolg vortäuschen.

## Report-Back
