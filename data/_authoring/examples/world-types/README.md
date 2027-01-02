# Welttyp-Referenzen (Schema 2)

Diese vollständigen Referenz-Snapshots sind **Autorenbeispiele**, keine veröffentlichten Welten. Die Datei enthält nach Art und ID gruppierte Definitionen, wie DraftGraph sie prüft; referenzierte illustrative PNG-Namen sind vor einem echten Upload durch Asset-IDs der neuen Welt mit der passenden Rolle zu ersetzen. Für apply_changes das Weltobjekt per create_world, Missionen per upsert_mission und Ressourcen/Bauwerke/Basis/Fortschritt/Belohnungen/Items per upsert_content übertragen. ID-Zuweisung und @-Aliase verwenden wie in den anderen Beispielen. Das Weltobjekt enthält die komplette Definition (Karten nur bei hero_rpg). Keine separaten Spieltest-Aufträge nötig.

- single-game.json: keine Karte, Kapitel oder Missionen; direktes Kartenduell, Teilnahme- und Siegesprämie, kosmetisches Sammelitem, gemeinsames Stadtviertel und einziges legendäres Bauwerk. Der konservative Pflichtweg verdient Holz über zwei regulär verlorene Partien, rüstet dann die Zentrale auf.
- hero-rpg.json: RPG-Hub mit drei Helden, davon zwei Starter, eine Freischaltung per ersten Sieg, Training, Rang und Ausrüstung, eine Kampagne mit drei zunehmenden Begegnungen einschließlich Boss, frei wiederholbare Ressourcengewinne, gemeinsame Stadt und legendäre Ausbaustufe pro Kapitel. Alle Kampfkonfigurationen verwenden exakt den Weltkatalog. So sieht der **alte Einstieg** aus: jede Hauptmission braucht eine `squad_battle`-Begegnung, der Kader steht sofort.
- **Gemischter Einstieg** ergänzt im Weltobjekt `hero_rpg.campaign_policy` und je Pflichtmission `encounter`; Erzählmissionen tragen keine `squad_battle`-Begegnung. Der Kader ist erst nach der referenzierten Pflichtmission verfügbar. Kompaktes Beispiel (gleiche Helden wie hero-rpg.json, Missions-IDs nur illustrativ):

```json
{
  "hero_rpg": {
    "roster_id": "waldteam", "team_size": 2, "heroes": ["...wie hero-rpg.json..."],
    "campaign_policy": { "mode": "mixed", "roster_after_node": { "map_id": "waldkarte", "node_id": "kapitel1_ende" } }
  },
  "mission": {
    "m01": { "events": [{ "type": "dialog", "config": {} }], "encounter": "story" },
    "m02": { "events": [{ "type": "dialog", "config": {} }], "encounter": "story" },
    "m03": { "events": [{ "type": "squad_battle", "config": {} }], "encounter": "battle" }
  }
}
```

`m01` und `m02` sind Pflichtmissionen ohne Kampf; der Knoten `kapitel1_ende` liegt auf `m02` (der Freischaltung). Ab `m03` folgt mindestens eine Pflichtbegegnung. Freiwillige Knoten (etwa zwei getrennte Übungen zwischen zwei Pflichtmissionen) brauchen kein `encounter`; vor der Freischaltung dürfen sie keine Begegnung enthalten. Trainingsbegegnungen tragen in der `squad_battle`-Konfiguration `tactics: {"training": true}`.

get_schema(world,2) enthält beide Weltbeispiele; get_capabilities listet drei verfügbare Welttypen. Alle Schemata, Graphen, Stadt-Pflichtwege und Releaseverträge der Beispiele sind ohne Medienupload prüfbar.

- micro-rally.json: Single-Game-Welttyp mit direktem 2,5D-Rennen und
  Computergegnern, deterministischem Rennzustand, Ergebnisprämien, Bestzeit
  und demselben Stadt-/Kosmetiksystem wie die Kartenduellwelt.
