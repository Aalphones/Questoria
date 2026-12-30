# Welttyp-Referenzen (Schema 2)

Diese vollständigen Referenz-Snapshots sind **Autorenbeispiele**, keine veröffentlichten Welten. Die Datei enthält nach Art und ID gruppierte Definitionen, wie DraftGraph sie prüft; referenzierte illustrative PNG-Namen sind vor einem echten Upload durch Asset-IDs der neuen Welt mit der passenden Rolle zu ersetzen. Für apply_changes das Weltobjekt per create_world, Missionen per upsert_mission und Ressourcen/Bauwerke/Basis/Fortschritt/Belohnungen/Items per upsert_content übertragen. ID-Zuweisung und @-Aliase verwenden wie in den anderen Beispielen. Das Weltobjekt enthält die komplette Definition (Karten nur bei hero_rpg). Keine separaten Spieltest-Aufträge nötig.

- single-game.json: keine Karte, Kapitel oder Missionen; direktes Kartenduell, Teilnahme- und Siegesprämie, kosmetisches Sammelitem, gemeinsames Stadtviertel und einziges legendäres Bauwerk. Der konservative Pflichtweg verdient Holz über zwei regulär verlorene Partien, rüstet dann die Zentrale auf.
- hero-rpg.json: RPG-Hub mit drei Helden, davon zwei Starter, eine Freischaltung per ersten Sieg, Training, Rang und Ausrüstung, eine Kampagne mit drei zunehmenden Begegnungen einschließlich Boss, frei wiederholbare Ressourcengewinne, gemeinsame Stadt und legendäre Ausbaustufe pro Kapitel. Alle Kampfkonfigurationen verwenden exakt den Weltkatalog.

get_schema(world,2) enthält beide Weltbeispiele; get_capabilities listet drei verfügbare Welttypen. Alle Schemata, Graphen, Stadt-Pflichtwege und Releaseverträge der Beispiele sind ohne Medienupload prüfbar.

- micro-rally.json: Single-Game-Welttyp mit direktem 2,5D-Rennen und
  Computergegnern, deterministischem Rennzustand, Ergebnisprämien, Bestzeit
  und demselben Stadt-/Kosmetiksystem wie die Kartenduellwelt.
