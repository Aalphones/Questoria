# ADR-051 · Kräfte sind Gegenstände

**Angenommen am 25.12.2026.** Ergänzt [ADR-036](036-basis-und-produktion.md), [ADR-041](041-erreichbarkeit-und-community-vertrag.md) und [ADR-050](050-klettern-als-eventtyp.md).

## Entscheidung

Eine Kraft ist ein gewöhnlicher Gegenstand der Welt mit dem Feld `power`. Er entsteht durch Flicken: Der Spieler bezahlt mit Rohstoffen und besitzt das Ding danach für immer.

- **Zwei Kräfte, geschlossene Liste.** `glide` ist der Schirm und lässt die Figur gleiten, `light` ist die Laterne und macht Leuchtflächen tragfähig. Eine neue Kraft braucht Spielregeln im Browser und kommt erst danach in die Liste. Namen, Bilder und Geschichte legt die Welt fest.
- **Geflickt wird mit Rohstoffen.** `costs` nennt sie wie bei Gebäuden. Auch ein Gegenstand ohne `power` darf `costs` haben und lässt sich flicken, etwa als Schlüssel zu einer Mission. Beides verlangt eine Basis.
- **Jedes Ding gibt es einmal.** Die Aktion `repair_item` prüft Besitz und Kosten, zieht ab und legt Menge 1 an. Ein zweiter Auftrag aus einem Doppeltipp oder einem anderen Tab findet das Ding vor und zieht nichts ab. Der Spielstand behält sein Format.
- **Das Level fragt nicht nach dem Ding.** Die Mission gibt die besessenen Kräfte über `EventContext` weiter. Wer ein Level mit Schirm bauen will, verlangt ihn in der Bedingung der Mission mit `item_owned`.
- **Der Nachweis flickt mit.** Der Schritt `repair` in `required_path` bezahlt wie der Browser. Jedes Ding mit `costs` muss erreichbar sein und im Nachweis geflickt werden. Verlangt eine Mission ein Ding, dessen Material nur hinter ihr liegt, scheitert die Prüfung mit der Kette aus Mission, Ding und Rohstoff.
- **Kletterlevel zählen als Quelle.** Der Nachweis rechnet je Rohstoff mit der kleinsten Menge aller Fassungen und nur mit dem, was die Figur mit den verlangten Kräften erreicht, Fäden bei jedem Lauf, Knöpfe und Fundstücke nur im ersten.
- **Das Atelier ist ein eigener Bildschirm.** `base.atelier_asset_id` ist sein Hintergrund, `building.opens: "atelier"` macht ein Gebäude zum Eingang. Nach dem Flicken führt der Hauptknopf direkt in die erste offene Mission, die dieses Ding verlangt.
- **Die Stadt verstärkt, sie ersetzt nicht.** Ausgebaute Gebäude dürfen später die Zeit einer Kraft, den Farbfleck je Faden und die Beute einer Mission vergrößern (`level.perks`). Kein Level darf eine solche Wirkung voraussetzen, und die Levelprüfung rechnet nie damit.

## Alternativen

- **Kräfte als eigener Inhaltstyp:** Sauber getrennt, aber Besitz, Belohnung, Prüfung und Spielstand müssten alles ein zweites Mal können.
- **Kräfte als Belohnung einer Mission:** Ohne neue Aktion möglich. Dem Sammeln fehlt dann das Ziel, und das Atelier hätte keinen Zweck.
- **Kräfte aus der Stadtstufe ableiten:** Verknüpft beide Teile eng, macht aber jeden Umbau der Stadt zur Änderung am Weg durch die Missionen.
- **Eigener Endpunkt zum Flicken:** Verstößt gegen den Schnitt aus [ADR-004](004-event-engine.md).

## Konsequenzen

- `repairItem` in `economy.rules.ts` und `repair` in `ProgressionValidator.php` rechnen dasselbe. Beide Seiten nur gemeinsam ändern.
- Braucht ein Level eine Kraft, die weder seine Mission noch deren Gebiet mit `item_owned` verlangt, lehnt die Prüfung es ab und nennt die Kraft. Geprüft wird zusätzlich mit jeder Kraft, die ein Spieler schon haben kann, damit auch der Schirm niemanden festsetzt oder am Tor vorbeiführt.
- `level.perks` kam mit den Stadtregeln und wirkt im Spiel (`services/perks.rules.ts`). Die Zeit verlängert nur die befristeten Helfer, Schirm und Laterne halten ohnehin dauerhaft.
