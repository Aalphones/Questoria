# Phase 7 · Kräfte und Atelier

## Kontext

[Kontrakt Kräfte](README.md#kräfte-item) · Entwurf: „Atelier“ · A/services/{world-actions,world-actions.types,catalog.rules,economy.rules,progression.rules,base-view.rules,savegame-codec}.ts, A/features/events/platformer/{skills,powers}.ts, B/Authoring/{EconomyCatalog,ProgressionValidator}.php, B/Validators/SavegameValidator.php, T/schemas/v2/, [ADR-036](../../decisions/036-basis-und-produktion.md).

## Umsetzung

- [ ] ADR-051 anlegen: Kräfte sind Gegenstände, geflickt wird mit Rohstoffen, Stadtstufen verstärken sie.
- [ ] Schema, Typen und Referenz: `item.power`, `description`, `description_audio_path`, `costs`, Bedingung `item_owned`, Schritt `repair`.
- [ ] `repair_item` in `reduce` und `replay`: prüft Kosten und Besitz, zieht ab, legt Menge 1 an. Ablehnungen `not_enough` und `already_owned` nach dem Muster der vorhandenen Gründe. Doppelt gesendete Aktionen wirken einmal.
- [ ] `EconomyCatalog`: `power` verlangt `costs` und eine Basis (`power_without_costs`, `power_without_base`), Verweise geprüft. `ProgressionValidator`: Schritt `repair` in `prove`, Fakt `item:id` in `conditions` und `reachability`. Eine Mission, die ein Ding verlangt, dessen Material nur hinter ihr liegt, wird abgelehnt.
- [ ] Besessene Kräfte kommen über `EventContext` ins Klettern: `glide` als Schirm, `light` als Laterne. Die Steuerung zeigt eine Kraft nur, wenn man sie hat.
- [ ] Route `theme/:themeId/atelier`: die Werkstatt als Bild, Dinge der Welt hängen darin, grau bis sie geflickt sind. Antippen öffnet den Zettel mit Name, Satz, Abspiel-Symbol, Preis und Hauptknopf „Flicken“. Fehlt Material, nennt der Zettel die Mission, die es bringt, und der Hauptknopf führt dorthin.
- [ ] Flicken zeigt 1,5 Sekunden Naht und Farbe, danach führt der Hauptknopf „Weiter“ an den neuen Ort nach der Regel im Kontrakt.
- [ ] Zugang: über das Gebäude mit `category: workshop` und `opens: "atelier"` in der Stadt und über „Weiter“ auf der Karte, wenn Flicken der nächste Zug ist. Das freiwillige Feld `building.opens` (einziger Wert `atelier`) in Schema und Referenz aufnehmen. Hintergrundbild ist `base.atelier_asset_id`, ohne Bild gilt die Papierfläche des Weltkleids.

## Abnahmekriterien

- [ ] Vom Ergebnis eines Laufs bis in das neue Level mit der neuen Kraft sind es höchstens vier Tipps, keiner davon auf einer Übersichtskarte.
- [ ] Nach dem Flicken gleitet die Figur im nächsten Lauf. Ohne Schirm ist dieselbe Stelle nicht zu schaffen.
- [ ] Doppeltes Tippen und zwei offene Tabs ziehen das Material nur einmal ab.
- [ ] Eine Welt, deren Kraft unerreichbares Material verlangt, scheitert in der Vollprüfung mit Ort und Grund.
- [ ] Welten ohne `power` verhalten sich wie vorher. `composer lint`, `npm run lint`, `npm run build` und `tools/m3/run.sh` bestehen.

## Report-Back
