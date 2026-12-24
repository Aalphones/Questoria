# Phase 9 · Stadtregeln im Browser

## Kontext

[Kontrakt Stadt](README.md#stadt) und [Spielstand](README.md#spielstand) · A/services/{economy.rules,production.rules,catalog.rules,world-actions,world-actions.types,base-view.rules,progression.rules,savegame-codec}.ts, B/Validators/SavegameValidator.php, B/Repositories/SavegameRepository.php, T/schemas/v2/, [ADR-036](../../decisions/036-basis-und-produktion.md), `docs/conventions/typescript.md`. Diese Phase ändert keine Ansicht. Die bestehende Basis spielt weiter.

## Umsetzung

- [ ] ADR-052 anlegen. Schema, Typen und Referenz für `base.city` und die neuen Felder an `building`, `level` und `blueprint`.
- [ ] `A/services/city.rules.ts`, reine Funktionen: `cityLayout` (Viertel offen oder zu, Wasser, Straßen aus Content und Spielstand, belegte Felder), `touchesRoad`, `residents`, `workers`, `joyBonus` nach der Formel im Kontrakt, `canPlace`, `canLayRoad`, `canRemoveRoad`, `canRemove`. Jede Absage nennt einen Grund aus einer geschlossenen Menge: `occupied`, `outside`, `closed_district`, `water`, `needs_road`, `needs_residents`, `not_enough`, `storage_full`, `road_in_use`, `not_unlocked`, `already_restored`.
- [ ] Gebäude ohne `needs_road`, Stufen ohne `residents` und Basen ohne `city` rechnen genau wie heute.
- [ ] Bauen in Viertel und auf Wasser verhindern. Der Bestand eines Spielstands bleibt gültig, auch wenn ein neues Release Straßen oder Viertel verschiebt: Ein Gebäude ohne Anschluss bleibt stehen, produziert nicht und sagt warum.
- [ ] `lay_roads` und `remove_roads` mit einer Feldliste, höchstens 64 Felder je Aktion, ganz oder gar nicht.
- [ ] `remove_building` erstattet Bau- und Ausbaukosten vollständig. Pflichtgebäude des Wegs und Wahrzeichen sind ausgenommen.
- [ ] `restore_landmark`: Viertel offen, Ruine noch nicht aufgebaut, Material vorhanden. Das Gebäude entsteht an seinem festen Platz auf Stufe 1. Bis dahin belegt die Ruine ihre Felder und wirkt nicht. Absagen `closed_district`, `already_restored`, `not_enough`.
- [ ] `start_order`: Gebäude steht, ist angeschlossen und frei, Rezept gehört zur Stufe. `units` nach Freude-Bonus, abgerundet, wird beim Start festgeschrieben. Abholen über das vorhandene `collect`, was nicht ins Lager passt, bleibt im Auftrag stehen. Ausbauen bricht einen Auftrag nicht ab.
- [ ] Zeit: Aufträge und Produktion rechnen gegen dieselbe Uhr wie `settle`. Läuft die Geräteuhr zurück, bleibt der Auftrag offen, nichts geht verloren.
- [ ] `buy_idea`: Preis, Bedingung und „noch nicht im Besitz“. Ein Bauplan mit `level: 2` schaltet den Ausbau frei, mehrere Baupläne je Gebäude sind erlaubt (`catalogRules.plans` umbauen).
- [ ] Spielstandsprüfung im Backend um Form und Obergrenzen von `roads` (4096) und `orders` (512) ergänzen. Größe eines Stands mit 200 Gebäuden messen, sie bleibt unter der Grenze von 262144 Byte.
- [ ] `tools/city/probe.cjs` bündelt die Regeln wie `tools/platformer/rules.cjs` und spielt feste Fälle durch: bauen, Straße ziehen, Anschluss verlieren, Bewohner fehlen, Freude 0, 50 und darüber, Auftrag über Nacht, Lager voll, abreißen, Ruine im geschlossenen Viertel, Ruine aufbauen, alter Spielstand.

## Abnahmekriterien

- [ ] Alle Fälle der Probe bestehen, jeder mit erwartetem Grund.
- [ ] Doppelte Aktionen und ein Abgleich zwischen zwei Tabs ergeben denselben Stand wie eine einfache Ausführung.
- [ ] Die Basis der Probewelt Signalhafen zeigt vor und nach der Phase dieselben Mengen, Stufen und Bauplätze.
- [ ] `npm run lint`, `npm run build`, `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back
