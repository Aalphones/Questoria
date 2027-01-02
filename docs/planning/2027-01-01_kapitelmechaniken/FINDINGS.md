# Erkenntnisse

Format für offene Punkte je Phase

`- [ ] → Phase N: <Erkenntnis, Beleg und Auswirkung>`

- [ ] → Phase 1–9: `$defs.presentation` ist jetzt das Profilobjekt der Erzählbühne; die bisherige Reveal-Darstellung heißt `$defs.presentation_reveal`. Wer Reveal-Schemata oder `schemaFor(...,'presentation')` nachbaut, muss auf den neuen Namen zeigen (`ContentSchemaCatalog::guide('reveal', 2)` tut es bereits). Alte Zeichenketten an `presentation` bleiben gültig; ein Objektprofil und freie Legacy-Ebenen (`dialog.scene`, `pages[].layers`, nichtleere `scenes[].layers`) schließen sich im selben Ereignis aus. Profile stehen in `mechanics.json` je Ereignistyp und erscheinen in `get_schema`/`get_capabilities`.
- [ ] → Phase 3–8: Die gemeinsamen Verträge stehen in `features/events/scene-media/` (`stage-clock.ts`, `scene-host.ts`, `scene-layout.ts`, `scene-presets.ts`, `action-input.ts`, `scene-session.ts`), aber `SceneLayerView`, Canvas und die Erzählkomponenten lesen die berechnete Pose und die Presets noch nicht. Neue Kapitelprofile dürfen keine zweite Uhr und keine eigenen Preset-Zweige einführen, sondern müssen diese Module anbinden.
- [ ] → Phase 8: `StageClock` und `SceneHost` sind die vorgesehenen Zeitquellen für Musikmarken; die optionale Musik-Zeitquelle ist noch nicht angeschlossen.
- [ ] → Phase 9: `squad_battle.tactics` nutzt `legalMoves` als gemeinsame Quelle und merkt einmalige Aktionen in `Battle.spent`; gespeicherte Zugverläufe sind über `battleBinding` an die Begegnung gebunden. Spätere Kampf- oder Übungsvarianten müssen `play`/`replay` nutzen und dürfen keine eigene Zugprüfung einführen. Die Konzeptzahlen für M03/M05/M10/M18 stehen noch aus.
