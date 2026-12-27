# 9 – Dächer: „Die Dachgärten“ und „Die Uhrwerkstube“

## Kontext

[Vertrag und Abnahme](README.md), Report-Backs der Phasen 2 und 8, [Gestaltung](artifacts/gestaltung.md), [Beispielwelt](../../../../data/_authoring/examples/laternenhof/README.md), [Schema](../../../../data/_authoring/JSON_SCHEMA_REFERENCE.md), Skills `flux2-bilder`, `krea2-bilder`, `vertonung`, `audio-erzeugen`. Welt per Questoria-MCP als Entwurf bearbeiten.

## Arbeit und Abnahme

- [x] Zwei neue Hauptmissionen vor dem dunklen Turm, in dieser Reihenfolge: „Die Dachgärten“ (`level`, Klettern mit Messingaufzügen und schwebenden Brettern) und „Die Uhrwerkstube“ (`special`, Memory oder Lichterfolge im Mittelpunkt, ohne Klettern). Der Turm bleibt Finale (`boss`).
- [x] Die Spur zum Docht läuft über beide Räume zum Turm; die Auflösung bleibt dort. Turm-Dialoge an den neuen Weg anpassen.
- [x] Je Mission Dialoge und Aufnahmen, Hintergründe, Knotenbild, Pakete samt Trophäen, Feier, Fortschrittsregeln und `required_path`; `validate_draft` Stufe `full` ohne Blocker und Warnungen.
- [x] Vorlage, `medien.json`, README-Tabellen nachziehen. In der Vorschau beide Kapitel von vorn durchspielen, mit frischem und mit weit gespieltem Stand.

## Report-Back

Stand 27.12.2026: auf questoria.info veröffentlicht, Release `f7b14a1ab77e1f7ad02e3dedbd669684`, privat. `validate_draft` Stufe `full` ohne Blocker und Warnungen. 13 neue Bilder und 23 neue Aufnahmen, Aufnahmen ungehört. Vorschau und Spiel sind nicht durchgespielt, das übernimmt Sascha (Ansage vom 27.12.2026).

Abweichungen:

- Das Klettern kennt keine bewegten Plattformen. „Messingaufzüge“ sind Federmarkisen, „schwebende Bretter“ Stege über Gruben.
- „Die Dachgärten“ wird nach Fehlern gewertet, nicht nach Fundstücken: der Fundmodus verlangt genau ein Kletterlevel.
- Die Trophäenpakete beider Missionen sind angelegt, aber nicht eingetragen (Server noch ohne die Felder), siehe Phase 10.
- Je eine Dialogzeile im Turm und im Wäschesturm ist an den neuen Weg angepasst.
- Spielstände, die den Turm schon offen haben, behalten ihn und können beide neuen Level überspringen (ADR-041).
