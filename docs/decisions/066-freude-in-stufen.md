# ADR-066 · Freude in Stufen, Boni ohne Stapeln

**Angenommen am 29.12.2026.** Ergänzt [ADR-052](052-stadtregeln.md), [ADR-058](058-dauerproduktion.md) und [ADR-065](065-eine-stadt-aus-weltstaenden.md). Der bisherige Freude-Aufschlag bis 50 % entfällt.

## Entscheidung

- **Bewohner, Arbeitsplätze und Freude zählen stadtweit**, als Summen aller Welten.
- **Freude wirkt in drei Stufen**, nur auf Rezepte: unter den Bewohnern 85 %, ab gleich viel 100 %, ab dem 1,25-Fachen 120 %, ohne Bewohner 100 %. Vorhandene Städte können weniger liefern als vorher. Schon gelagerte Ware bleibt.
- **Menge je Durchgang:** `floor(units × Stufe × (100 + Bereich) / 10000)`, **mindestens 1**. Ohne diese Untergrenze stünde eine Werkstatt, die ein Stück je Durchgang macht, bei 85 % ganz still.
- **Fehlen Bewohner, pausieren Werkstätten** in fester Reihenfolge: Welten nach `world_id`, darin Gebäude nach Kennung. Das kommt nur durch Releasewechsel oder eine fehlende Welt vor. Nichts wird zerstört.
- **Einflussbereiche** (`area` je Gebäudestufe) wirken auf jede Werkstatt, deren Grundfläche im Umkreis liegt, auch über Weltgrenzen. Es gilt der höchste, nichts addiert sich. Ein Bereich wirkt nur, solange sein Gebäude Arbeitskräfte und, wenn verlangt, einen Weg hat.
- **Die Erreichbarkeitsprüfung des Servers** rechnet immer mit 85 % und ohne Bereich. Was dort aufgeht, geht in jeder Stadt auf.

## Folgen

- Vor jedem Zug aus der Stadtansicht rechnet das Spiel alle Welten ab. Ein Kulturbau ändert deshalb nicht, was anderswo schon gelaufen ist. Ändert sich die Freude ohne Stadtzug (Releasewechsel, Zurücksetzen), gilt für die noch nicht abgerechnete Zeit anderer Welten die neue Stufe.
- Freude, Arbeitsplätze und Bereiche einer anderen Welt stehen auf dem Stand ihres letzten Zugs.

## Alternativen

- **Aufschlag stufenlos bis 50 %:** nicht ablesbar, was der nächste Kulturbau bringt.
- **Abrunden ohne Untergrenze:** kleine Werkstätten liefern bei 85 % nichts.
- **Bereiche addieren:** viele kleine Schmuckbauten wären stärker als jede Planung.
