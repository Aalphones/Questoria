# Phase 7 · Kräfte und Atelier

## Kontext

[Kontrakt Kräfte](README.md#kräfte-item) · Entwurf: „Atelier“ · A/services/{world-actions,world-actions.types,catalog.rules,economy.rules,progression.rules,base-view.rules,savegame-codec}.ts, A/features/events/platformer/{skills,powers}.ts, B/Authoring/{EconomyCatalog,ProgressionValidator}.php, B/Validators/SavegameValidator.php, T/schemas/v2/, [ADR-036](../../../decisions/036-basis-und-produktion.md).

## Umsetzung

- [x] ADR-051 anlegen: Kräfte sind Gegenstände, geflickt wird mit Rohstoffen, Stadtstufen verstärken sie.
- [x] Schema, Typen und Referenz: `item.power`, `description`, `description_audio_path`, `costs`, Bedingung `item_owned`, Schritt `repair`.
- [x] `repair_item` in `reduce` und `replay`: prüft Kosten und Besitz, zieht ab, legt Menge 1 an. Ablehnungen `not_enough` und `already_owned` nach dem Muster der vorhandenen Gründe. Doppelt gesendete Aktionen wirken einmal.
- [x] `EconomyCatalog`: `power` verlangt `costs` und eine Basis (`power_without_costs`, `power_without_base`), Verweise geprüft. `ProgressionValidator`: Schritt `repair` in `prove`, Fakt `item:id` in `conditions` und `reachability`. Eine Mission, die ein Ding verlangt, dessen Material nur hinter ihr liegt, wird abgelehnt.
- [x] Besessene Kräfte kommen über `EventContext` ins Klettern: `glide` als Schirm, `light` als Laterne. Die Steuerung zeigt eine Kraft nur, wenn man sie hat.
- [x] Route `theme/:themeId/atelier`: die Werkstatt als Bild, Dinge der Welt hängen darin, grau bis sie geflickt sind. Antippen öffnet den Zettel mit Name, Satz, Abspiel-Symbol, Preis und Hauptknopf „Flicken“. Fehlt Material, nennt der Zettel die Mission, die es bringt, und der Hauptknopf führt dorthin.
- [x] Flicken zeigt 1,5 Sekunden Naht und Farbe, danach führt der Hauptknopf „Weiter“ an den neuen Ort nach der Regel im Kontrakt.
- [x] Zugang: über das Gebäude mit `category: workshop` und `opens: "atelier"` in der Stadt und über „Weiter“ auf der Karte, wenn Flicken der nächste Zug ist. Das freiwillige Feld `building.opens` (einziger Wert `atelier`) in Schema und Referenz aufnehmen. Hintergrundbild ist `base.atelier_asset_id`, ohne Bild gilt die Papierfläche des Weltkleids.

## Abnahmekriterien

- [x] Vom Ergebnis eines Laufs bis in das neue Level mit der neuen Kraft sind es höchstens vier Tipps, keiner davon auf einer Übersichtskarte.
- [x] Nach dem Flicken gleitet die Figur im nächsten Lauf. Ohne Schirm ist dieselbe Stelle nicht zu schaffen.
- [x] Doppeltes Tippen und zwei offene Tabs ziehen das Material nur einmal ab.
- [x] Eine Welt, deren Kraft unerreichbares Material verlangt, scheitert in der Vollprüfung mit Ort und Grund.
- [x] Welten ohne `power` verhalten sich wie vorher. `composer lint`, `npm run lint`, `npm run build` und `tools/m3/run.sh` bestehen.

## Report-Back

Stand 25.12.2026. Dinge mit `costs` hängen kaputt im Atelier, werden dort mit Rohstoffen geflickt und wirken danach im Klettern. Entscheidung: [ADR-051](../../../decisions/051-kraefte-als-gegenstaende.md). Es gibt keinen neuen Endpunkt und kein neues Spielstandformat.

**Geprüft im lokalen Edge gegen nachgebildete API-Antworten:**

- Vom Ergebnis eines Laufs bis in das neue Level sind es drei Tipps: Atelier, Flicken, Weiter.
- Mit Schirm fällt die Figur mit 2,5 statt 16,7 Kacheln je Sekunde. In der Regelprobe sind Turm und Hof nur mit Schirm und Laterne zu schaffen.
- Doppeltipp und zwei offene Tabs ziehen das Material einmal ab.
- Fehlt Material, nennt der Zettel die Mission, und Atelier wie Karte führen dorthin.
- Atelier bei 844 × 390, 390 × 844, 360 × 740 und 1366 × 768, dazu Tastatur und reduzierte Bewegung.
**Geprüft in der Vollprüfung mit abgewandelten Welten:** Eine gute Welt besteht. Abgelehnt werden ein Nachweis ohne Flicken (`locked_step`), eine Mission, die ihr eigenes Material voraussetzt (`unreachable_mission` mit Kette und Grund), eine Kraft ohne Kosten, eine Kraft ohne Basis, zu hohe Kosten und eine unbekannte Kraft.

`composer lint`, `npm run lint`, `npm run build`, `node tools/platformer/probe.cjs` und `tools/m3/run.sh` bestehen.

**Abweichung vom Entwurf:** Der Preis steht auf dem Zettel („Zum Flicken: 4 Holz.“) statt klein auf dem Knopf. So stehen Preis und fehlendes Material an einer Stelle.

**Entscheidungen, die im Plan nicht standen:**

- Auch ein Ding ohne `power` lässt sich flicken, wenn es `costs` hat. Es öffnet dann nur Missionen.
- Fundsachen aus Kletterleveln zählen im Nachweis als Quelle, je Rohstoff mit der kleinsten Menge aller Fassungen. Sonst ließe sich keine Welt freigeben, deren Garn nur im Level liegt.
- Der Nachweis muss jedes Ding mit `costs` flicken, sonst meldet er `incomplete_path`.
- Entsteht der fehlende Rohstoff in der Stadt, führt der Hauptknopf dorthin statt in eine Mission.
- `building.category` kommt erst mit den Stadtregeln in Phase 9. Der Eingang hängt allein an `building.opens`.

**Risiko:** Der Server merkt noch nicht, wenn Material im Level unerreichbar liegt oder ein Level eine Kraft braucht, die seine Mission nicht verlangt. Das schließt Phase 8. Echtes Backend, Touch-Gerät und die gesprochenen Sätze im Atelier sind ungeprüft.
