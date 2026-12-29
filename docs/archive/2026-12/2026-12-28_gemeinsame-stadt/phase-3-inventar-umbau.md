# Phase 3: Inventar, Umbau, Abreißen, flacher Plan, Kartendeko

## Kontext

Lesen: README (Kontrakt), `artifacts/stadt.html` (Funktionen `inventory`, `stockCards`, `rebuildMenu`, `release`, `raze`, `clutter`, `fence`), Komponenten aus Phase 2, `services/{economy,city,production}.rules.ts`, `world-actions.ts`.

## Abnahmekriterien

- „Einlagern“ legt ein Gebäude ins Inventar: Lagerware des Gebäudes geht ins Zentrallager, Produktion endet, Bewohner und Freude entfallen. Abgewiesen wird es für Zentrale, Wahrzeichen, das letzte vom Weg verlangte Gebäude, bei fehlenden Bewohnern und wenn das Zentrallager Ware oder Bestand nicht fasst.
- Inventar-Fenster: Reiter nach Kategorie, Suche, je Gebäudeart und Stufe eine Karte mit „Auf Lager: n“, „Hinstellen“ und „?“. Der Knopf „Inventar“ trägt die Anzahl. Aufstellen kostet nichts; ein eingelagertes Gebäude zählt zur Höchstzahl.
- Umbau: Gebäude antippen, ziehen, einlagern, aus dem Inventar hinstellen; „Rückgängig“ stellt exakt den Ausgangsstand her, „Speichern“ schreibt je Welt einen Zug `rearrange`. Während des Umbaus wird nichts gebucht. Tausch zweier Plätze ist möglich.
- Abreißen: Modus mit Hinweiszeile, Antippen zeigt am Gebäude „Abreißen/Behalten“; Erstattung wie bisher.
- Flacher Plan: Gebäude als farbige Grundflächen mit Symbol, Straßen und freie Felder sichtbar; auch im Umbau.
- Freie Felder tragen Büsche, Steine, Blumen oder Gras; sie verschwinden unter Gebäude, Straße, Ruine und Schatten und kehren danach wieder. Verschlossene Viertel sind eingezäunt, das Umland ist bewachsen. Nichts davon steht im Spielstand.

## Checkliste

- [x] Züge `store_building`, `place_stored`, `rearrange` in `world-actions.ts` und `economy.rules.ts`; Prüfungen wie `canRemove`, Produktionseintrag und Alt-Auftrag des Gebäudes entfernen. `rearrange` prüft Land, Wasser und eigene Gebäude am Endstand, nicht die Belegung durch andere Welten (die prüft der Entwurf in der Ansicht). Alle drei in `SUBSTANTIVE`.
- [x] Komponenten Inventar, Umbau-Leiste, Abreiß-Modus; flacher Plan im Zeichner.
- [x] Deko: stabile Streuung aus den Stadtkoordinaten (Funktion `hash` des Entwurfs), eigene Bilder ab Phase 8, bis dahin gezeichnete Formen.
- [x] `features/base/` entfernen, sobald nichts mehr darauf verweist (Zeichenmodule nach `features/city/` verschieben), eigener Commit.
- [x] `docs/code-map.md`, `docs/glossary.md` (Inventar) nachziehen.

## Report-Back

29.12.2026. Typprüfung, Lint und Build grün. Durchgeklickt im Browser mit nachgebildeter Schnittstelle (390×844, 844×390, 1366×800): „Rückgängig“ bucht nichts, „Speichern“ und „Abreißen“ buchen je einmal, „Behalten“ nichts. Nicht ausgeliefert, am Gerät ungeprüft. Ziehen per Finger und der Tausch zweier Plätze sind nicht durchgeklickt.

Abweichungen:

- Der Umbau nutzt das Inventar-Fenster; eine dauerhafte Seitenliste wie im Entwurf gibt es nicht.
- „Plan“ und die Umbau-Knöpfe sitzen unten, der Entwurf hatte „Plan“ zusätzlich in der oberen Umbau-Leiste.
- Der Kartenknopf heißt „Info“ statt „?“ und klappt die Beschreibung in der Karte auf.
- Die Züge stehen in `city-moves.rules.ts`, die Deko in einem eigenen Modul `canvas/city-deco.ts`.
- Zentrale, Wahrzeichen, letztes vom Weg verlangtes Gebäude und laufende Aufträge werden schon im Entwurf abgewiesen, die übrigen Regeln erst beim Speichern.

Nebenbei: `tools/city/rules.cjs` zeigte nach dem Verschieben noch auf den alten Ordner und ist nachgezogen.
