# Phase 2 · Romy in Bewegung

## Kontext

[Figuren](figuren.md) · [Feiern und Easter Eggs](feiern.md) (Romys Posen) · [AGENTS.md](../../../AGENTS.md), Abschnitt „Charaktere mit Blender“ · Stand des 3D-Tests im [Probestück](../../archive/2026-12/2026-12-22_probestueck/phase-4-ausstattung.md), Abschnitt „3D-Test“ · Modelle und Ansichten unter `data/themes/nachtatelier/_entwuerfe/romy_3d/`, freigestellte Seitenbilder unter `romy_seite/` · T/`ASSET_REQUIREMENTS.md` (Figur im Klettern), Regeln der [Asset-Bibliothek](../2026-12-23_asset-bibliothek.md). Eigene Station, nichts nebenbei.

Sascha hat am 23.12.2026 zwei Wege verworfen: vier einzeln erzeugte Laufbilder (hakelig) und einen Lauf aus bewegten Einzelteilen (Gliedmaßen wirken seltsam). Beide werden nicht wiederholt.

## Umsetzung

- [x] Zusätzlich zu den Laufbildern Romys Jubelschritte, Drehung mit Schirm, Fingerhutkreisel und kurzen Gruß für die [Feiern](README.md#belohnungen-und-versteckte-szenen) erzeugen. Bewegungen mit gemeinsamer Fußlinie rendern und die ruhigen Schlussposen liefern. Die Entscheidung für ein Standbild beim Laufen hebt den Auftrag für eigene Jubelszenen nicht auf.

- [x] Körper und Kopf aus `romy_3d/` in Blender zusammensetzen, Netz auf höchstens 60 000 Dreiecke verkleinern, Farben auf das kleine Netz übertragen. Vergleich mit `romy_neutral.png` von vorn und von der Seite.
- [x] Skelett und Bewegungen aus einer freien Vorlage (CC0 oder CC-BY-4.0) übertragen: Stand, Lauf, Sprung, Fall, Gleiten mit Schirm, Hocken. Herkunft und Lizenz festhalten.
- [x] Seitenansicht mit fester Kamera und dem Licht der Welt rendern: Lauf 8 Bilder, übrige Bewegungen 1 bis 4, je 512 × 512, freigestellt, gemeinsame Fußlinie, Blick nach rechts.
- [x] Den Lauf als kurze Schleife über einem Dach des Nachtateliers zeigen, im echten Lauftempo. Sascha entscheidet per Auswahlfrage: nehmen, nacharbeiten oder Standbild.
- [x] Nach Zustimmung in der Entwurfsvorschau eines Levels ansehen und die `.blend`-Datei nach `asset-bibliothek/eigene/` ablegen.

## Abnahmekriterien

- [x] Romy ist neben ihrem Bild aus dem Dialog sofort als dieselbe zu erkennen.
- [x] Füße rutschen im Lauf nicht über den Boden, Kopf und Hände springen zwischen zwei Bildern nicht.
- [x] Saschas Entscheidung steht im Report-Back. Fällt sie auf das Standbild, bleibt der Plan ohne weitere Änderung ausführbar.

## Report-Back

Abgeschlossen am 28.12.2026. Sascha hat am bewegten Bild entschieden:

- **Lauf:** „Langer Schritt“, 2,8 Kacheln je Durchgang, statt des kurzen Schritts mit 1,7. Das Standbild als Rückfall entfällt.
- **Jubelposen:** zuerst nacharbeiten, weil Ärmel und Jacke bei gehobenen Armen verdreht wirkten. Ursache war ein zusammenhängendes Netz unter der Achsel. Nach der Trennung übernommen.

**Ergebnis**

- **Figur:** 59 290 Dreiecke mit Skelett, neutraler und lachender Kopf. Neben `romy_neutral.png` als dieselbe zu erkennen. Ablage mit Vorschau, `.blend`, zwei GLB-Dateien, Skripten und Herkunft: `asset-bibliothek/eigene/romy/`, im Katalog eingetragen.
- **Bilder fürs Klettern:** 14 Stück in 512 × 512 unter `data/themes/nachtatelier/sprites/romy/klettern/`: `romy_stand`, `romy_lauf_1` bis `_8`, `romy_sprung`, `romy_sprung_2`, `romy_fall`, `romy_gleiten`, `romy_hocken`. Das Spiel benutzt davon Stand, Lauf und ein Luftbild.
- **Jubelbilder:** 40 Stück in 1024 × 1024 unter `…/romy/jubel/`, alle Schlussbilder mit derselben Fußlinie bei Zeile 983. Folgen und Bilddauern stehen in [Feiern](feiern.md#romys-bilder).
- **Schrittlänge im Spiel:** neues freiwilliges Feld `look.hero.stride`. Ohne Angabe bleibt es bei 1,7, andere Welten ändern sich nicht.
- **Bewegungsquelle:** `Jog_Fwd_Loop` aus der [Universal Animation Library von Quaternius](https://quaternius.itch.io/universal-animation-library) (CC0-1.0) für den Oberkörper im Lauf. Die Beine sind auf die Schrittlänge gerechnet, alle übrigen Haltungen selbst gestellt.

**Geprüft**

- Im Lauf rutscht der stehende Fuß höchstens 1,4 von 512 Pixeln, der Kopf bewegt sich zwischen zwei Bildern höchstens 11,6 Pixel. Die Hände sind nur nach Augenmaß geprüft.
- Stand, Lauf, Sprung und Gleiten in einem Level des Laternenhofs angesehen, Desktop und 844 × 390, gegen eine nachgebildete API. Der Schirm des Spiels sitzt in Romys Hand. Das ersetzt die Entwurfsvorschau, denn die Welt entsteht erst in Phase 3.
- Prüfkette grün. Das Server-Schema nimmt `stride` von 1 bis 4 an und lehnt andere Werte ab. Nicht ausgeliefert, auf keinem echten Gerät gesehen.
