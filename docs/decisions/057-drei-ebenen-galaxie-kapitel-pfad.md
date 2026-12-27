# ADR-057 · Drei Ebenen: Galaxie, Kapitelauswahl, Kapitelpfad

**Angenommen am 26.12.2026.** Löst [ADR-025](025-endlose-galaxiekarte.md) ab, außerdem für Welt- und Gebietskarten [ADR-019](019-panzoom-ohne-bibliothek.md), [ADR-020](020-freischaltung-abgeleitet-und-persistiert.md), [ADR-022](022-kartenausschnitt-und-zoomboden.md) und [ADR-023](023-nebel-als-eigene-schicht.md). Schränkt [ADR-049](049-rahmen-und-weltkleid.md) für diese drei Bildschirme ein.

## Kontext

Endlose Planetenkarte, Panorama-Weltkarte und frei platzierte Ortsmarken haben weder technisch noch optisch überzeugt. Sascha hat drei Bildschirme eines Rennspiels als Vorbild vorgegeben und verlangt, dass dieses Muster für alle Welten verbindlich ist.

## Entscheidung

Jede Welt wird über genau drei Ebenen betreten. Autoren liefern Bilder und Reihenfolge, die Anordnung berechnet das Spiel.

1. **Galaxie:** freigestellte Weltinseln, versetzt über die Fläche verteilt, fester Platz je Welt. Auswahl zeigt ein Fußfeld mit Trophäenstand und „Los geht's!“.
2. **Kapitelauswahl:** waagerecht blätterbare Hochformatkarten mit Vorschaubild und Trophäenstand, eine je Etappe in Etappenreihenfolge.
3. **Kapitelpfad:** verbundene Knoten in Spielreihenfolge. Geschlossene Menge der Knotenarten: `level`, `special`, `boss`, `reward`; dazu Hinweisort und Entdeckung aus dem Bestand. Ein gewählter Knoten zeigt rechts das Banner mit drei Zielen, ihren Belohnungen und dem Startknopf.

- Die drei Sterne einer Mission heißen und erscheinen als Trophäen. Wertung und Spielstände bleiben. Die zweite und dritte Trophäe können eigene einmalige Belohnungen tragen; die erste ist der Erstabschluss.
- Kartenkoordinaten (`x`, `y`, `tile_id` an Etappen und Knoten) bestimmen die Anzeige nicht mehr. Die Felder bleiben im Format, damit ältere Releases lesbar sind.
- Die drei Bildschirme haben eine eigene Schrift und eigene Formen. Die Farben sind in jeder Welt dieselben aus der Questoria-Palette (warmes Dunkelbraun, Terrakotta, Pergament). Das Weltkleid gilt dort nicht. Galaxie und Kapitelpfad liegen vor dem gezeichneten Weltraum (Sascha, 27.12.2026).
- Kein Shop, keine Kaufwährung, kein Überspringen, keine zeitgesperrten Kapitel.

## Alternativen

- **Freie Koordinaten je Knoten behalten:** Autoren müssten blind Prozentwerte raten, und jede Welt sähe anders schief aus.
- **Nur Kartenbilder verschönern:** Löst weder Bedienung noch Fortschrittsanzeige.

## Konsequenzen

- `ui/galaxy-canvas` und `ui/map-canvas` entfallen. Der Eintrag `tiles_revealed` im Spielstandjournal bleibt lesbar.
- Jede Welt braucht Inselbild, Logo, Kapitelbilder und Knotenbilder. Die Maße stehen in den Autorenregeln.
- Die Gestaltung im Einzelnen: [docs/design/ebenen.md](../design/ebenen.md), die Bildvorlagen in [WORLD_SCREENS.md](../../data/_authoring/image-prompts/WORLD_SCREENS.md).
