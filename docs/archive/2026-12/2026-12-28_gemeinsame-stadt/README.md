# Eine gemeinsame Stadt über alle Welten

Jedes Spielerprofil hat genau eine Stadt. Jede Welt trägt dazu Land, Gebäude, Rohstoffe und ein legendäres Bauwerk bei. Grundlage ist das Konzept `6e2609a807c71cb03defba71c76b9d05` (Version 7, `get_concept`) und der abgenommene Klick-Entwurf [`artifacts/stadt.html`](artifacts/README.md). Phase 0 darf sofort laufen, alles ab Phase 1 erst nach Kapitel 1 des Nachtateliers.

| Phase | Inhalt | Stufe | Status |
|---|---|---|---|
| 0 | [Gebäude nach Grundfläche zeichnen, Pflaster ohne Naht](phase-0-renderer.md) — Entwicklungsauftrag `9580bba7`, unabhängig vom Nachtatelier | standard | complete |
| 1 | [Stadtstand aus den Weltständen](phase-1-stadtstand.md) | heikel | complete |
| 2 | [Neue Stadtoberfläche: Karte, Bauen, Platzieren](phase-2-oberflaeche.md) — danach ausliefern und Sascha ansehen lassen | standard | complete |
| 3 | [Inventar, Umbau, Abreißen, flacher Plan, Kartendeko](phase-3-inventar-umbau.md) | standard | complete |
| 4 | [Mehrere Welten in einer Stadt, Baukatalog, Gelände](phase-4-welten.md) | standard | complete |
| 5 | [Freude, Bewohner und Einflussbereiche](phase-5-wirtschaft.md) | standard | complete |
| 6 | [Legendäre Gebäude](phase-6-legendaer.md) | standard | complete |
| 7 | [Autorenwerkzeuge und Leitfäden](phase-7-autoren.md) | standard | complete |
| 8 | [Inhalte, Bilder und Abnahme](phase-8-inhalte.md) | standard | complete |

## Grundentscheidung

Die Stadt ist kein eigenes Speicherdokument. Sie wird aus den Weltständen zusammengesetzt: Jeder Weltstand behält seine Gebäude, Rohstoffe, Produktion und Käufe und legt zusätzlich fest, wo sein Ursprung auf der Stadtkarte liegt. Außerdem schreibt er eine kurze Zusammenfassung (`share`) dessen, was er zur Stadt beiträgt. Jede Welt liest die Zusammenfassungen der anderen.

Folgen: Vorhandene Spielstände bleiben unverändert gültig, nichts wird umgerechnet oder umkopiert. Rohstoffe bleiben von selbst an ihre Welt gebunden. Es braucht keinen neuen Endpunkt. Züge zweier Welten sind nicht gemeinsam atomar; Überschneidungen, die offline auf zwei Geräten entstehen, räumt die Stadt beim nächsten Öffnen ins Inventar.

Verworfen: ein eigenes Stadtdokument mit allem Wirtschaftsstand. Es verlangt die Migration jedes Spielstands, einen neuen Endpunkt und eine Buchung über zwei Dokumente bei jeder Missionsbelohnung. Die Entscheidung wird in Phase 1 als `docs/decisions/065-eine-stadt-aus-weltstaenden.md` festgehalten.

## Kontrakt

Gilt ab Phase 1 für alle Phasen. Versions- und ADR-Nummern beziehen sich auf den Stand vom 28.12.2026; hat ein anderer Plan sie bis zur Umsetzung vergeben, gilt die nächste freie. Weltstand:

```ts
interface WorldProgress {
  readonly version: 4;                               // bisher 3
  readonly base: { readonly buildings: readonly BuildingInstance[] }; // x,y relativ zum Ursprung der Welt, dürfen negativ sein
  readonly stored?: readonly BuildingInstance[];     // Inventar, x/y ohne Bedeutung
  readonly city?: CityMembership;                    // fehlt bis zum ersten join_city
  readonly removedRoads?: readonly string[];         // vom Spieler entfernte Straßen aus dem Content, "x,y"
  // alle übrigen Felder unverändert
}
interface CityMembership {
  readonly origin: string;                           // "x,y": Stadtfeld des Weltursprungs
  readonly shifts?: Readonly<Record<string, string>>; // Viertel-ID → "dx,dy", nur für verlegte Viertel
  readonly share: CityShare;
}
interface CityShare {                                // alle Koordinaten sind Stadtfelder
  readonly land: readonly CityArea[];                // offene Viertel und gekaufte Randstücke
  readonly closed: readonly CityArea[];              // verschlossene Viertel, reserviert
  readonly water: readonly CityArea[];
  readonly rocks?: readonly CityArea[];
  readonly roads: readonly string[];
  readonly occupied: readonly CityArea[];            // Gebäude und Ruinen
  readonly residents: number;
  readonly jobs: number;
  readonly joy: number;
  readonly areas: readonly { readonly rect: CityArea; readonly radius: number; readonly percent: number }[];
}
```

`SavegameState.version` wird 5. `SavegameValidator.php` nimmt 5 an, weist die Rückstufung von 5 auf 4 ab (vorhandene Regel) und lässt Felder `x,y` mit negativem Vorzeichen zu.

Nachbarschaft: `WorldRules.neighbourhood?: readonly Neighbour[]` nennt je anderer Welt des Profils `{ worldId, share }` in Stadtfeldern; `neighboursOf(world, rules)` aus `city-land.rules.ts` rechnet sie in Felder der eigenen Welt um. `hasUnknownNeighbours` steht, solange der Stand einer anderen Welt nicht lesbar ist: Dann lehnen `join_city` und `tidy_city` ab, alles andere geht weiter. Nur das Journal baut beides (`SaveJournal.inCity`), auch für die Stadtansicht; die Zugprüfung liest sie ausschließlich aus den Regeln. Seit Phase 5 nennt `WorldRules.cityWorldId` zusätzlich die eigene Welt für die Pausenreihenfolge.

Rezeptmenge je Durchgang: `floor(units × Freudestufe × (100 + Weltbonus + Bereich) / 10000)`, mindestens 1 ([ADR-066](../../../decisions/066-freude-in-stufen.md)).

Neue Züge: `join_city`, `store_building {id}`, `place_stored {id, x, y}`, `rearrange {moves, store, place}`, `tidy_city`. Bestehende Züge bleiben.

Aus Phase 0 gilt `sprite_base` (Bodenanker und Maßstab je Stadt-Sprite, [Schnittstelle](phase-0-renderer.md#schnittstelle)); Stadtzeichner, Schatten und Rahmen aller späteren Phasen nutzen sie.

Neue Content-Felder, alle optional: je Gebäude `style`, `tall`, `legendary`, `needs_water`; je Gebäudestufe `area {radius, production_percent}`, `world_bonus {production_percent, storage_percent, mission_percent}`; je Viertel `ground`; je Stadt `rocks`. Jede Phase, die ein Feld einführt, zieht Schema, PHP-Prüfung und `data/_authoring/` im selben Commit nach.

## Finale Abnahmekriterien

- Aus jeder Welt führt „Meine Stadt“ auf dieselbe Karte mit denselben Gebäuden, Lagern und Rohstoffen.
- Ein vorhandener Laternenhof-Stand zeigt nach dem Update alle Gebäude an denselben Feldern, mit gleichem Lagerbestand, gleicher laufender Produktion, gleichen Medaillen und Käufen; es entstehen keine Kosten.
- Eine zweite Welt mit Stadt erscheint als eigenes Land auf derselben Karte. Ein Viertel dieser Welt lässt sich nur mit ihren Rohstoffen kaufen, genau einmal.
- Gebäude jeder Welt lassen sich auf jedem offenen Bauland platzieren, versetzen, einlagern und wieder aufstellen.
- Der Baukatalog findet in 120 Einträgen über Kategorie, Suche, Welt und „nur baubar“ jedes Gebäude; Telefon hoch, Telefon quer und Desktop sind bedienbar.
- Freude wirkt in drei Stufen (85 %, 100 % ab so viel Freude wie Bewohner, 120 % ab dem 1,25-Fachen); ohne Bewohner 100 %.
- Jede Welt mit Stadt hat genau ein legendäres Gebäude: Grundbau geschenkt ins Inventar, je Kapitel eine Stufe gegen Rohstoffe dieser Welt, Boni nur für diese Welt, keine Bauteile.
- Abbrechen beim Platzieren und beim Umbau ändert weder Rohstoffe noch Stadt.
- Jede Straße auf eigenem Land lässt sich entfernen und neu ziehen, auch die aus dem Content. Ein Gebäude ohne nötigen Anschluss ist rot hervorgehoben und steht still, bis wieder eine Straße daneben liegt.
- Die Oberfläche entspricht den Bildschirmen des abgenommenen Entwurfs.

## Von mir gesetzt

| Entscheidung | Grund |
|---|---|
| Kein eigenes Rathaus; die Zentrale jeder Welt bleibt ihre Zentrale | Der erste Laternenhof-Stand hat mit dem Hofhaus schon einen Kern |
| Keine Stadtmünzen (von Sascha entschieden); Bewohner sind die „Währung“ für Werkstätten | Vorhandene Regel `needs_residents` |
| Angeschlossen heißt: Straße direkt daneben, kein Netz bis zur Zentrale (von Sascha entschieden) | Kein vorhandenes Gebäude steht nach dem Update still |
| Keine Drehung von Gebäuden | Es gibt keine gedrehten Bilder |
| Keine Viertel mit Rohstoffen mehrerer Welten | Im Konzept freigestellt; ein Kauf über zwei Weltstände wäre nicht atomar |
| Stil, Größe und Sortierung liegen mit der Suche hinter einem Knopf | Der Entwurf hält die Kartenzeile frei; das Konzept verlangt die Filter |
| Stadtoberfläche in Farben und Schrift des Rahmens (ADR-049), nicht eines Weltkleids | Die Stadt gehört keiner Welt |
| Welt zurücksetzen entfernt ihr Land und ihre Gebäude aus der Stadt; fremde Gebäude darauf wandern ins Inventar | Zurücksetzen löscht heute schon Basis und Rohstoffe |
| Keine Prüfung der Platzierung auf dem Server | Das Konzept wünscht sie, ADR-004 verbietet Spielregeln im Backend; der Browser prüft und die Revision des Stands verhindert Doppelbuchungen |
| Deko auf freien Feldern ist reine Anzeige, aus der Lage berechnet | Nichts zu speichern, nichts zu räumen |
| „Zuletzt freigeschaltet“ merkt sich der Browser je Gerät | Der Spielstand kennt keinen Zeitpunkt der Freischaltung |
| Bereichsbonus wirkt nur auf die Produktion | Das Konzept will im ersten Ausbau wenige Effekte; Freude bleibt stadtweit |

## Bewusst nicht dabei

Favoriten, „zuletzt verwendet“ und Vorrang einzelner Gebäude bei Arbeitskräftemangel (im Konzept freigestellt); Höhenstufen und Tunnel (Beispiel für eine künftige Bergwelt).

## Risiken

- 🟡 **Speichergrenze:** Ein Weltstand darf 256 KiB groß sein, `share` kommt hinzu. Check in Phase 1: `encodedBytes` des größten vorhandenen Stands vor und nach `join_city` messen; über 200 KiB werden Straßen und Belegung in `share` als Rechtecke zusammengefasst.
- 🟡 **Wirtschaft über Welten:** Produktion wird erst beim nächsten Zug abgerechnet. Jeder Stadtzug rechnet deshalb zuerst alle Welten mit Stadt ab (`settle`). Check in Phase 5: Park in Welt B bauen, Lagerstand einer Werkstatt in Welt A davor und danach.
- 🟡 **Abnahme mit zwei Welten:** Laternenhof und Nachtatelier sind veröffentlicht. Der Weltwechsel und der Viertelkauf in der angemeldeten App stehen als Probe aus.

## Summary

Jedes Profil hat eine gemeinsame Stadt aus den Weltständen mit neuer Oberfläche, Inventar, Umbau, Freude in Stufen, legendären Gebäuden und Autorenwerkzeugen. Seit dem 29.12.2026 sind die Stadt-App und die Releases mit der Lichterkrone im Laternenhof und dem Flickenturm im Nachtatelier auf questoria.info veröffentlicht. Die Abnahme in der angemeldeten App und die Hörprobe stehen aus. Den Stand je Kriterium dokumentiert [Phase 8](phase-8-inhalte.md#report-back).

## Files touched

`frontend/src/app/features/city/`, `frontend/public/deco/`, `backend/src/Authoring/`, `backend/src/Mcp/`, `backend/migrations/`, `data/_authoring/`, `tools/city/`, `docs/decisions/`.

## Commits

`03d0528`, `718873f`, `66e7421`, `fdbe4b2`, `6214eb2`, `9377009`, `2b09495`, `d6c1c35`, `f79518c`, `a09e7dc`, `5db5602`, `5b2c68a`.

## Deviations from plan

- Keine private Probewelt (Saschas Entscheidung).
- Ein Flitzeschuhe-Kästchen in „knopfkiste“, damit die Kräfte der Lichterkrone wirken.
- Gesammelte Probe am Gerät nicht gelaufen.

## Follow-ups

- Konzept Version 8 (rechteckige Grundrisse in jeder Welt) kam nach der Planung und ist nicht Teil dieses Plans.
- Am Gerät Weltwechsel, Viertelkauf, Umbau, Einlagern, Ausbau legendärer Gebäude, Deko und Zeichenreihenfolge langer Gebäude prüfen. Neue Sprachaufnahmen anhören.
