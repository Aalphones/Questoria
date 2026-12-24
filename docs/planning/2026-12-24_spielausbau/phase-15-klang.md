# Phase 15 · Musik und Geräusche

## Kontext

[Kontrakt Klang](README.md#klang) · A/services/{narration,game-sound}.service.ts (zweiter aus Phase 14), A/ui/game-menu/, A/features/episode/, B/Authoring/{AssetValidator,DraftValidator,DraftGraph}.php, T/schemas/v2/, T/`ASSET_REQUIREMENTS.md`, Skill `audio-erzeugen`. Medien brauchen Sitzung und Weltzugriff ([ADR-029](../../decisions/029-geschuetzte-auslieferung.md)).

## Umsetzung

- [ ] Schema, Typen, Medienrollen und Referenz für `music_asset_id` an `world`, `area`, `mission`, `base.city` und für `world.sounds` mit der geschlossenen Menge aus dem Kontrakt.
- [ ] `A/services/music.service.ts`: ein Stück zur Zeit, Endlosschleife, 1,5 Sekunden Überblendung beim Wechsel der engsten Angabe. Gleiche Musik läuft über den Bildschirmwechsel hinweg weiter. Start erst nach der ersten Berührung, Pause bei verdecktem Tab.
- [ ] Beim Vorlesen sinkt die Musik auf 25 Prozent und steigt danach wieder, Geräusche auf die Hälfte.
- [ ] `game-sound.service.ts` spielt Dateien aus `world.sounds` über den vorhandenen `AudioContext`, höchstens vier zugleich, dasselbe Geräusch frühestens nach 60 Millisekunden erneut. Ohne Datei klingt ein kurzer erzeugter Ton nur bei `collect`, `gate_right`, `gate_wrong` und `mission_done`.
- [ ] Menü: Schalter Musik und Ton getrennt, je Gerät gemerkt. „Ton“ aus schaltet alles stumm, auch das Vorlesen.
- [ ] `ASSET_REQUIREMENTS.md`: Musik mp3, 60 bis 180 Sekunden, nahtlose Schleife, 128 Kilobit, ein einheitlicher Pegel von −18 LUFS. Geräusche mp3 bis 2 Sekunden. Rezept mit ACE-Step und Stable Audio, Sascha hört jede Probe vor dem Einbau.

## Abnahmekriterien

- [ ] Karte, Klettern und Stadt mit eigener Musik gehen weich ineinander über, ohne Doppelspiel bei schnellem Wechsel.
- [ ] Jeder vorgelesene Satz ist über der Musik zu verstehen.
- [ ] Gesperrtes Abspielen beim ersten Laden führt weder zu einer Fehlermeldung noch zu einem späteren Startversatz.
- [ ] Eine Welt ohne Musik und Geräusche bleibt spielbar und still. `npm run lint`, `npm run build`, `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back
