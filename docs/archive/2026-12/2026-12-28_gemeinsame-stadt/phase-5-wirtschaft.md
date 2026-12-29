# Phase 5: Freude, Bewohner und Einflussbereiche

## Kontext

Lesen: README (Kontrakt), `services/{city,production,perks,base-view}.rules.ts` (`joyBonus`, `orderUnits`, `staffReason`, `produce`, `cutOffBuildings`), `docs/decisions/052`, `058`, `backend/src/Authoring/{EconomyCatalog,CityRules,ProgressionValidator,MissionYield}.php`.

Freude in drei Stufen ist eine Entscheidung Saschas: Der bisherige Aufschlag bis 50 % entfällt, vorhandene Städte können weniger liefern als heute.

## Abnahmekriterien

- Stadtweit: Bewohner, Arbeitsplätze und Freude sind die Summen aller Welten. Freude unter den Bewohnern: 85 %; ab gleich viel: 100 %; ab 125 %: 120 %; ohne Bewohner 100 %. Beispiel: 100 Bewohner und 120 Freude ergeben 100 %, 125 Freude ergeben 120 %.
- Die Stufe wirkt wie der bisherige Aufschlag nur auf Rezepte. Schon gelagerte Ware bleibt, auch wenn das Gebäudelager dadurch kleiner wird.
- Reichen die Bewohner nicht (nur durch Releasewechsel oder fehlende Welt möglich), pausieren Werkstätten in fester Reihenfolge (Welten nach `world_id`, Gebäude nach Kennung). Nichts wird zerstört; das Gebäude nennt „n Bewohner fehlen“.
- Ein Gebäude mit `area` erhöht die Menge jeder Werkstatt, deren Grundfläche im Umkreis liegt, auch über Weltgrenzen. Mehrere Bereiche addieren sich nicht, es gilt der höchste. Menge je Durchgang: `floor(units × Freudestufe × (100 + Weltbonus + Bereich) / 10000)`. Ein Bereich wirkt nur, solange sein Gebäude Arbeitskräfte und, wenn verlangt, einen Weg hat.
- Ein pausiertes oder unterversorgtes Gebäude nennt die Gegenmaßnahme (Wohnhaus bauen, Weg legen, Kultur bauen); ihr Knopf öffnet das passende Baumenü.
- „Einfluss“ unter „Ansicht“ zeigt die Bereiche und die betroffenen Werkstätten mit Prozentwert, beim Platzieren eines solchen Gebäudes automatisch.
- Gebäudefenster und Info zeigen Stimmung, Bereichsbonus und Pausengrund; „Lager und Freude“ zeigt Bewohner, Arbeitende, Freie und die drei Stufen mit ihren Schwellen.

## Checkliste

- [x] `joyBonus` durch `joyPercent` ersetzen (alle Aufrufer), `orderUnits` nach der Formel; Pausenliste an `produce` wie `isCutOff` übergeben.
- [x] `shareOf` liefert `residents`, `jobs`, `joy`, `areas`.
- [x] Feld `area` (Radius 1–12, Prozent 1–50) in Schema, `EconomyCatalog.php`, `CityRules.php`; Erreichbarkeitsprüfung in `ProgressionValidator.php` und `MissionYield.php` auf die niedrigste Stufe 85 % rechnen.
- [x] Oberfläche nach Entwurf (`lager`, Einfluss-Schalter).
- [x] Check aus den Risiken: Lagerstand vor und nach einem Parkbau in einer anderen Welt.
- [x] ADR-066 „Freude in Stufen, Boni ohne Stapeln“, `data/_authoring/` nachziehen.

## Report-Back

Fertig am 29.12.2026. Nicht ausgeliefert, Oberfläche nicht am Bildschirm geprüft.

- Die Regeln stehen in `services/city-work.rules.ts` ([ADR-066](../../../decisions/066-freude-in-stufen.md)).
- Von Sascha entschieden: Ein Rezeptdurchgang liefert mindestens 1 Stück. Sonst stünde die Knopfwerkstatt des Laternenhofs (1 Knopf je Durchgang) bei 85 % still.
- `EconomyCatalog.php` und `MissionYield.php` brauchten keine Änderung. Die Prüfung in `ProgressionValidator.php` rechnet mit 85 %.
- Im Stadtbeispiel der Autorenschemas wartet der Pflichtweg jetzt zwei Durchgänge auf das erste Brot.
- Risiko-Check: Ein Park in Welt B ändert den Lagerstand in Welt A nicht, weil jeder Stadtzug vorher alle Welten abrechnet (Fall in `tools/city/shared.cjs`). 🟡 Ändert sich die Freude ohne Stadtzug, gilt die neue Stufe auch für noch nicht abgerechnete Zeit.
