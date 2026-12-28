# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [ ] → Phase 3: Seit ADR-057 gibt es keine Welt- und Gebietskarte mehr. Pflicht sind Insel, Logo, Beschreibung mit Aufnahme, Kapitelbild, Stimmungsbild und Knotenbilder ([WORLD_SCREENS.md](../../../data/_authoring/image-prompts/WORLD_SCREENS.md)); die Phase ist entsprechend umgeschrieben.
- [ ] → Phase 5: Ein Kapitel braucht mindestens drei Hauptmissionen mit Knotenbild, die letzte als `boss`, und eine Truhe. `second_trophy_reward_ids` und `third_trophy_reward_ids` je bewerteter Mission sind als einmalige Zugabe möglich ([Schema-Referenz](../../../data/_authoring/JSON_SCHEMA_REFERENCE.md)).
- [ ] → Phase 3: Figurenbilder liegen fertig unter `data/themes/nachtatelier/sprites/<figur>/`. Die Körpergrößen stecken im Bild; nicht neu zuschneiden. Wirken die Flicklinge im Dialog zu groß oder zu klein, ihre Höhe ändern (Werte im Report-Back von Phase 1).
- [ ] → Phase 3: Romys Jubelbilder sind fertig, Namen und Bilddauern stehen in [Feiern](feiern.md#romys-bilder). Seifenblasenkrone, Garnfaden, Wasserlinie und Zifferblatt fehlen darin und kommen mit den übrigen Figuren.
- [ ] → Phase 3: Weitere Haltungen von Romy entstehen in Minuten aus `asset-bibliothek/eigene/romy/` in Drive (Anleitung in der README dort), nicht neu mit dem Bildmodell.
- [ ] → Phase 5: Romys Kletterbilder liegen unter `data/themes/nachtatelier/sprites/romy/klettern/`. In `look.hero` gehören `idle` = `romy_stand`, `run` = `romy_lauf_1` bis `_8`, `jump` = `romy_sprung` und `stride: 2.8`. `romy_sprung` passt auch zum Gleiten, dort sitzt der Schirm des Spiels in der Hand. Fall und Hocken zeigt das Spiel nicht.
- [ ] → Phase 5: `stride` kennt questoria.info erst nach der nächsten Auslieferung. Vorher lehnt der Server den Entwurf ab, ohne den Wert rutschen Romys Füße.
