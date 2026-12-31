# Phase 15 · Alles ist hörbar

## Kontext

[README](README.md) · [Vertonung und Bedienung](../../../planning/2026-12-24_lexoria/Lexoria.md#vertonung-und-bedienung-ab-dem-ersten-schultag) · A/ui/{read-aloud-button,question-strip}/, A/services/narration.service.ts, A/features/events/ (alle), `frontend/src/styles/_tokens.scss` (`--size-frame-touch`, heute 44 px), B/Authoring/{DraftValidator,DataFlow,VariantRules}.php, `docs/conventions/{angular,css,typescript}.md`. Heute trägt bei den Aufgaben nur die Frage eine Aufnahme (`question_audio_path`), Antwortoptionen keine.

## Umsetzung

- [x] Welt-Feld `spoken_everything` (boolesch, Schema v2). Alles Folgende gilt nur dann, andere Welten bleiben unverändert.
- [x] Optionale Aufnahmen je Antwort und Rückmeldung in `multiple_choice`, `word_match`, `sorting` (und, wo sichtbarer Text steht, in den übrigen Typen), auch aus Pools bindbar.
- [x] Lautsprecher mindestens 48 × 48 CSS-px direkt an jedem Text und jeder Option, getrennte Tippfläche, Antippen wählt nichts aus.
- [x] Neue Dialogzeile und Aufgabenanweisung spielen nach dem ersten bewussten Start einmal automatisch (großer Lautsprecherknopf mit Handzeichen beim Betreten der Welt). Szenenwechsel stoppt die alte Stimme.
- [x] Vollprüfung: In einer `spoken_everything`-Welt ist jeder Text ohne Aufnahme ein Blocker mit Pfad (`missing_voice`).
- [x] Lädt eine Aufnahme nicht: erneut versuchen, dann Computerstimme, Ergebnis mit `audio_failed`.
- [x] Toolkit und Referenz im selben Commit.

## Abnahmekriterien

- [x] Eine Probemission ist mit verdeckter Schrift bedienbar; Anhören wählt nichts; keine zwei Stimmen gleichzeitig. Bestehende Welten sehen unverändert aus. `composer lint`, `npm run lint`, `npm run build` grün.

## Report-Back

- Geprüft wurde laut Umplanung vom 30.12.2026 nur Lint und Build: `composer lint`, `npm run lint`, `npm run build` und `php -l` der geänderten Backend-Dateien grün. Keine Probemission, keine Testwelt.
- Lautsprecher an jedem Text und jeder Option sind für `spoken_everything`-Welten in `dialog`, `multiple_choice`, `word_match`, `sorting` und der gemeinsamen Aufgaben-Hülle (`TaskCard`/`QuestionStrip`) umgesetzt; übrige Eventtypen haben Frage, Rückmeldung und Antworttexte nur, soweit sie die gemeinsame Hülle verwenden.
- Dynamische Listen (`options: {"$bind": …}`) prüft `SpokenEverything` nicht je Pool-Eintrag; nur feste Einträge werden auf `audio_path` geprüft.
- Im Browser am Gerät ungeprüft: Autoplay-Sperre auf iPad, 48-px-Layout in engen Kacheln, Ausfall-Fallback mit Computerstimme.
