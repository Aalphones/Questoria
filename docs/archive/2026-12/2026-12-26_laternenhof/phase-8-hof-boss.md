# 8 – Hof: „Der Wäschesturm“ und die beiden Truhen

## Kontext

[Vertrag und Abnahme](README.md), [Geschichte aus Phase 2](phase-2-abenteuer.md) mit Report-Back, [Gestaltung](artifacts/gestaltung.md), [Beispielwelt](../../../../data/_authoring/examples/laternenhof/README.md), [Schema](../../../../data/_authoring/JSON_SCHEMA_REFERENCE.md), [Kletterspiel](../../../decisions/047-platformer-auf-2d-canvas.md), Skills `flux2-bilder`, `krea2-bilder`, `vertonung`, `audio-erzeugen`. Welt per Questoria-MCP als Entwurf bearbeiten. Vorhandene Kennungen und die Fundstellen der alten Level erhalten.

## Arbeit und Abnahme

- [x] Dritte Hauptmission im Hof als `boss` nach der Lichtertreppe: Sturm in den Wäscheleinen, längeres und anspruchsvolleres Kletterlevel mit zwei Abschnitten und Bildfrage dazwischen, für Kinder lösbar, ohne Lebenszähler oder Zeitdruck. Die Geschichte schließt das Kapitel und führt zum Turm.
- [x] Vollständig wie die Level aus Phase 2: Dialoge und Aufnahmen, Hintergründe, Fassaden, Knotenbild, Erst-, Wiederholungs- und Trophäenpakete, Feier.
- [x] Je Kapitel eine Truhe als freiwillige Mission mit `kind: "reward"` und einem `reward`-Schritt: im Hof nach der zweiten Mission, auf den Dächern vor dem Turm. Truhenbild und Ansage.
- [x] Fortschrittsregeln, `required_path`, Erfolge und Stadtpreise nachziehen; `validate_draft` Stufe `full` ohne Blocker und Warnungen. Ein Spielstand, der den Hof schon geschafft hat, wird erklärt geprüft: Das Turmkapitel ist dann bis zum Boss gesperrt, nichts geht verloren.
- [ ] Vorlage, `medien.json`, README-Tabellen nachziehen. In der Vorschau bei 844 × 390 und 390 × 844 durchspielen.

## Report-Back

Stand 27.12.2026: auf Saschas Wunsch auf questoria.info veröffentlicht (Release `6017a3d9852ff37ff1aa67e7c482bb17`, Sichtbarkeit unverändert privat), vorher Stufe `full` ohne Blocker und Warnungen. Kein Code-Deploy. Das Durchspielen übernimmt Sascha selbst.

- **Boss „Der Wäschesturm“:** nach der Lichtertreppe, mit Eröffnungsdialog, Kletterabschnitt, Bildfrage (Wäscheklammer), zweitem Kletterabschnitt, Memory mit vier Wäschepaaren und Abschlussdialog. Mit Medaille, Erfolg „Sturmbezwinger“, Feier und Paketen für Erstabschluss, Wiederholung, Trophäe 2 und 3.
- **Truhen:** je eine freiwillige Belohnungsmission im Hof (nach der zweiten Mission) und auf den Dächern (nach dem Boss, vor dem Turm).
- **Regeln:** Die Dächer und die Turmmission verlangen den Boss, `required_path` enthält Hoftruhe, Boss und Dachtruhe.
- **Medien:** Bilder und 18 Sprachaufnahmen hochgeladen, Dateien unter `data/themes/laternenhof/medien/` außerhalb von Git. Die Aufnahmen sind ungehört.
- **Abweichung Spielstand:** Die Erwartung „Turmkapitel bis zum Boss gesperrt“ gilt für bestehende Spielstände nur teilweise. Einmal erreichte Gebiete und Missionen bleiben offen (ADR-041, `progression.rules.ts`): Wer den Hof schon geschafft hat, behält die Dächer und, falls bereits freigeschaltet, die Turmmission und kann den Boss überspringen. War die Turmmission noch nicht frei, ist sie bis zum Boss gesperrt. Die Dachtruhe öffnet erst nach dem Boss. Es geht nichts verloren. Geprüft am Code, nicht am Spielstand.
- **Nicht geprüft:** Die Vorschau verlangt eine Anmeldung, deshalb wurde weder bei 844 × 390 noch bei 390 × 844 durchgespielt.
