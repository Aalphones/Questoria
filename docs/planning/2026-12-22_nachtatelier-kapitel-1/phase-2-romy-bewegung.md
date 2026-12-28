# Phase 2 · Romy in Bewegung

## Kontext

[Figuren](figuren.md) · [Feiern und Easter Eggs](feiern.md) (Romys Posen) · [AGENTS.md](../../../AGENTS.md), Abschnitt „Charaktere mit Blender“ · Stand des 3D-Tests im [Probestück](../../archive/2026-12/2026-12-22_probestueck/phase-4-ausstattung.md), Abschnitt „3D-Test“ · Modelle und Ansichten unter `data/themes/nachtatelier/_entwuerfe/romy_3d/`, freigestellte Seitenbilder unter `romy_seite/` · T/`ASSET_REQUIREMENTS.md` (Figur im Klettern), Regeln der [Asset-Bibliothek](../2026-12-23_asset-bibliothek.md). Eigene Station, nichts nebenbei.

Sascha hat am 23.12.2026 zwei Wege verworfen: vier einzeln erzeugte Laufbilder (hakelig) und einen Lauf aus bewegten Einzelteilen (Gliedmaßen wirken seltsam). Beide werden nicht wiederholt.

## Umsetzung

- [ ] Zusätzlich zu den Laufbildern Romys Jubelschritte, Drehung mit Schirm, Fingerhutkreisel und kurzen Gruß für die [Feiern](README.md#belohnungen-und-versteckte-szenen) erzeugen. Bewegungen mit gemeinsamer Fußlinie rendern und die ruhigen Schlussposen liefern. Die Entscheidung für ein Standbild beim Laufen hebt den Auftrag für eigene Jubelszenen nicht auf.

- [ ] Körper und Kopf aus `romy_3d/` in Blender zusammensetzen, Netz auf höchstens 60 000 Dreiecke verkleinern, Farben auf das kleine Netz übertragen. Vergleich mit `romy_neutral.png` von vorn und von der Seite.
- [ ] Skelett und Bewegungen aus einer freien Vorlage (CC0 oder CC-BY-4.0) übertragen: Stand, Lauf, Sprung, Fall, Gleiten mit Schirm, Hocken. Herkunft und Lizenz festhalten.
- [ ] Seitenansicht mit fester Kamera und dem Licht der Welt rendern: Lauf 8 Bilder, übrige Bewegungen 1 bis 4, je 512 × 512, freigestellt, gemeinsame Fußlinie, Blick nach rechts.
- [ ] Den Lauf als kurze Schleife über einem Dach des Nachtateliers zeigen, im echten Lauftempo. Sascha entscheidet per Auswahlfrage: nehmen, nacharbeiten oder Standbild.
- [ ] Nach Zustimmung in der Entwurfsvorschau eines Levels ansehen und die `.blend`-Datei nach `asset-bibliothek/eigene/` ablegen.

## Abnahmekriterien

- [ ] Romy ist neben ihrem Bild aus dem Dialog sofort als dieselbe zu erkennen.
- [ ] Füße rutschen im Lauf nicht über den Boden, Kopf und Hände springen zwischen zwei Bildern nicht.
- [ ] Saschas Entscheidung steht im Report-Back. Fällt sie auf das Standbild, bleibt der Plan ohne weitere Änderung ausführbar.

## Report-Back
