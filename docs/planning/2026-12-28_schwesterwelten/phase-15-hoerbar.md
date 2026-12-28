# Phase 15 · Alles ist hörbar

## Kontext

[README](README.md) · [Vertonung und Bedienung](../2026-12-24_lexoria/Lexoria.md#vertonung-und-bedienung-ab-dem-ersten-schultag) · A/ui/{read-aloud-button,question-strip}/, A/services/narration.service.ts, A/features/events/ (alle), `frontend/src/styles/_tokens.scss` (`--size-frame-touch`, heute 44 px), B/Authoring/{DraftValidator,DataFlow,VariantRules}.php, `docs/conventions/{angular,css,typescript}.md`. Heute trägt bei den Aufgaben nur die Frage eine Aufnahme (`question_audio_path`), Antwortoptionen keine.

## Umsetzung

- [ ] Welt-Feld `spoken_everything` (boolesch, Schema v2). Alles Folgende gilt nur dann, andere Welten bleiben unverändert.
- [ ] Optionale Aufnahmen je Antwort und Rückmeldung in `multiple_choice`, `word_match`, `sorting` (und, wo sichtbarer Text steht, in den übrigen Typen), auch aus Pools bindbar.
- [ ] Lautsprecher mindestens 48 × 48 CSS-px direkt an jedem Text und jeder Option, getrennte Tippfläche, Antippen wählt nichts aus.
- [ ] Neue Dialogzeile und Aufgabenanweisung spielen nach dem ersten bewussten Start einmal automatisch (großer Lautsprecherknopf mit Handzeichen beim Betreten der Welt). Szenenwechsel stoppt die alte Stimme.
- [ ] Vollprüfung: In einer `spoken_everything`-Welt ist jeder Text ohne Aufnahme ein Blocker mit Pfad (`missing_voice`).
- [ ] Lädt eine Aufnahme nicht: erneut versuchen, dann Computerstimme, Ergebnis mit `audio_failed`.
- [ ] Toolkit und Referenz im selben Commit.

## Abnahmekriterien

- [ ] Eine Probemission ist mit verdeckter Schrift bedienbar; Anhören wählt nichts; keine zwei Stimmen gleichzeitig. Bestehende Welten sehen unverändert aus. `composer lint`, `npm run lint`, `npm run build` grün.

## Report-Back
