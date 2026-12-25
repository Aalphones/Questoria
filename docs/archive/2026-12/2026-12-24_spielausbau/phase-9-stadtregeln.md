# Phase 9 · Stadtregeln im Browser

## Kontext

[Kontrakt Stadt](README.md#stadt) und [Spielstand](README.md#spielstand) · A/services/{economy.rules,production.rules,catalog.rules,world-actions,world-actions.types,base-view.rules,progression.rules,savegame-codec}.ts, B/Validators/SavegameValidator.php, B/Repositories/SavegameRepository.php, T/schemas/v2/, [ADR-036](../../../decisions/036-basis-und-produktion.md), `docs/conventions/typescript.md`. Diese Phase ändert keine Ansicht. Die bestehende Basis spielt weiter.

## Umsetzung

- [x] ADR-052 anlegen. Schema, Typen und Referenz für `base.city` und die neuen Felder an `building`, `level` und `blueprint`.
- [x] `A/services/city.rules.ts`, reine Funktionen: `cityLayout` (Viertel offen oder zu, Wasser, Straßen aus Content und Spielstand, belegte Felder), `touchesRoad`, `residents`, `workers`, `joyBonus` nach der Formel im Kontrakt, `canPlace`, `canLayRoad`, `canRemoveRoad`, `canRemove`. Jede Absage nennt einen Grund aus einer geschlossenen Menge: `occupied`, `outside`, `closed_district`, `water`, `needs_road`, `needs_residents`, `not_enough`, `storage_full`, `road_in_use`, `not_unlocked`, `already_restored`.
- [x] Gebäude ohne `needs_road`, Stufen ohne `residents` und Basen ohne `city` rechnen genau wie heute.
- [x] Bauen in Viertel und auf Wasser verhindern. Der Bestand eines Spielstands bleibt gültig, auch wenn ein neues Release Straßen oder Viertel verschiebt: Ein Gebäude ohne Anschluss bleibt stehen, produziert nicht und sagt warum.
- [x] `lay_roads` und `remove_roads` mit einer Feldliste, höchstens 64 Felder je Aktion, ganz oder gar nicht.
- [x] `remove_building` erstattet Bau- und Ausbaukosten vollständig. Pflichtgebäude des Wegs und Wahrzeichen sind ausgenommen.
- [x] `restore_landmark`: Viertel offen, Ruine noch nicht aufgebaut, Material vorhanden. Das Gebäude entsteht an seinem festen Platz auf Stufe 1. Bis dahin belegt die Ruine ihre Felder und wirkt nicht. Absagen `closed_district`, `already_restored`, `not_enough`.
- [x] `start_order`: Gebäude steht, ist angeschlossen und frei, Rezept gehört zur Stufe. `units` nach Freude-Bonus, abgerundet, wird beim Start festgeschrieben. Abholen über das vorhandene `collect`, was nicht ins Lager passt, bleibt im Auftrag stehen. Ausbauen bricht einen Auftrag nicht ab.
- [x] Zeit: Aufträge und Produktion rechnen gegen dieselbe Uhr wie `settle`. Läuft die Geräteuhr zurück, bleibt der Auftrag offen, nichts geht verloren.
- [x] `buy_idea`: Preis, Bedingung und „noch nicht im Besitz“. Ein Bauplan mit `level: 2` schaltet den Ausbau frei, mehrere Baupläne je Gebäude sind erlaubt (`catalogRules.plans` umbauen).
- [x] Spielstandsprüfung im Backend um Form und Obergrenzen von `roads` (4096) und `orders` (512) ergänzen. Größe eines Stands mit 200 Gebäuden messen, sie bleibt unter der Grenze von 262144 Byte.
- [x] `tools/city/probe.cjs` bündelt die Regeln wie `tools/platformer/rules.cjs` und spielt feste Fälle durch: bauen, Straße ziehen, Anschluss verlieren, Bewohner fehlen, Freude 0, 50 und darüber, Auftrag über Nacht, Lager voll, abreißen, Ruine im geschlossenen Viertel, Ruine aufbauen, alter Spielstand.

## Abnahmekriterien

- [x] Alle Fälle der Probe bestehen, jeder mit erwartetem Grund.
- [x] Doppelte Aktionen und ein Abgleich zwischen zwei Tabs ergeben denselben Stand wie eine einfache Ausführung.
- [x] Die Basis der Probewelt Signalhafen zeigt vor und nach der Phase dieselben Mengen, Stufen und Bauplätze.
- [x] `npm run lint`, `npm run build`, `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back

Stand 25.12.2026. Viertel, Wasser, Straßen, Bewohner, Freude, Aufträge, Ideen, Abreißen und Ruinen gelten als Regeln im Browser, bedienen lassen sie sich noch nicht. Entscheidung: [ADR-052](../../../decisions/052-stadtregeln.md). Es gibt keinen neuen Endpunkt und kein neues Spielstandformat.

**Geprüft:**

- `node tools/city/probe.cjs`: alle Fälle wie erwartet, jede Absage mit ihrem Grund. Darunter doppelte Züge, zwei Tabs über den echten Journal-Abgleich und ein alter Spielstand in einer umgebauten Stadt.
- Signalhafen und Wolkengarten, je zwei Releases: Alte und neue Regeln spielten dieselben 72.000 Zufallszüge. Spielstand, Rückmeldungen und Absagen waren nach jedem Zug gleich, ebenso 12.000 verglichene Ansichten der Basis mit Mengen, Stufen, Baumenü und Bauplätzen.
- Spielstandsprüfung im Backend: 4096 Straßen und 512 Aufträge gehen durch, je eins mehr und sieben kaputte Formen nicht. Ältere Stände ohne die Felder bleiben gültig.
- Größe: 200 Gebäude, 200 Aufträge und 600 Straßenfelder brauchen 73.273 Byte, mit 4096 Straßenfeldern 100.661 Byte. Erlaubt sind 262.144.
- Alle Beispiele im Schema bestehen die Formprüfung des Servers, vier kaputte Abwandlungen nicht.
- `tools/check.ps1` (mit `composer lint`), `node tools/platformer/probe.cjs` und `tools/m3/run.sh` bestehen.

**Über die Checkliste hinaus:**

- Der Browser bekommt `progression.required_buildings`, sonst wüsste er nicht, welche Gebäude Pflicht sind. `required_path` bleibt privat.
- Wahrzeichen ohne Kosten erscheinen von selbst, sobald ihr Viertel offen ist.
- `restore_landmark` prüft auch Bewohner und ob der Platz frei ist. Das Aufbauen brächte die Stadt sonst ins Minus.
- Die bestehende Basis nennt eine fehlende Straße am Gebäude und im Bauhinweis. Die Ansicht selbst ist unverändert.

**Nicht geprüft:** das ausgelieferte Backend und eine echte Stadtwelt im Browser. Eine Stadt lässt sich erst mit Phase 10 vollständig prüfen und mit Phase 11 bespielen.
