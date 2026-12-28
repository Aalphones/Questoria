# Phase 6: Legendäre Gebäude

## Kontext

Lesen: README (Kontrakt), Konzept Abschnitt „Verbindlicher legendärer Weltbau“, `artifacts/stadt.html` (Funktion `legend`), `services/{economy,reward,perks,production,requirement}.rules.ts`, `backend/src/Authoring/{EconomyCatalog,ProgressionValidator,MissionYield}.php`.

## Abnahmekriterien

- Ein Gebäude mit `legendary: true` wird beim Öffnen der Basis genau einmal ins Inventar gelegt (Kennung `legendary:<buildingId>`), auch für vorhandene Stände; kein zweites durch Neuladen, zweites Gerät oder Versetzen.
- Es lässt sich versetzen und einlagern, nicht abreißen und nicht zweimal bauen.
- Stufe 1 ist der kostenlose Grundbau; jede weitere Stufe verlangt ihr Kapitel und Rohstoffe dieser Welt. Schon abgeschlossene Kapitel zählen. Keine Bauteile.
- Fenster nach Entwurf: Reiter „Ausbau“ und „Alle Stufen“, Bild mit Stufenanzeige, je Rohstoff „nötig“ und „vorhanden“, Kapitelbedingung, „Abbrechen“ und „Ausbauen“; nicht baubar nennt den Grund.
- `world_bonus` der gebauten Stufe wirkt nur auf die eigene Welt: Produktion aller ihrer Werkstätten, Größe ihres Zentrallagers, wiederholbare Rohstoffe aus ihren Missionen. Erstbelohnungen (Karten, Medaillen, Baupläne, Truhen) bleiben einfach. Die höhere Stufe ersetzt die niedrigere.
- Vorhandene Perks (`power_seconds`, `color_radius`) wirken auch von legendären Stufen.
- Die Kapitelauswahl jeder Welt zeigt ihr legendäres Gebäude mit Bild, Stufe, nächstem Kapitel, Preis und Boni; Antippen führt in die Stadt. Sein Gebäudefenster nennt die aktiven Boni, beim Platzieren steht ein Hinweis, dass sie allen Gebäuden dieser Welt gelten, unabhängig vom Ort.

## Checkliste

- [ ] `openBase`: Grundbau nach `stored` legen, wenn weder gebaut noch eingelagert. `canRemove`: legendär ist `dependent`.
- [ ] `world_bonus` in `orderUnits` (Formel aus Phase 5), in der Kapazität (`settle`) und in `reward.rules.ts` neben `mission_bonus`.
- [ ] Felder `legendary`, `world_bonus` (je 1–100 %) in Schema, `EconomyCatalog.php`; Prüfung: höchstens ein legendäres Gebäude je Welt, `max_count` 1, Stufe 1 ohne Kosten, jede weitere mit `requires`, gleiche Grundfläche über alle Stufen.
- [ ] Stufenbild je Stufe wie bei anderen Gebäuden; Fenster-Komponente; `data/_authoring/` nachziehen, `docs/glossary.md` (legendäres Gebäude).

## Report-Back
