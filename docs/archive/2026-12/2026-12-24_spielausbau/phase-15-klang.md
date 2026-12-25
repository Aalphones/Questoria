# Phase 15 · Musik und Geräusche

## Kontext

[Kontrakt Klang](README.md#klang) · A/services/{narration,game-sound}.service.ts (zweiter aus Phase 14), A/ui/game-menu/, A/features/episode/, B/Authoring/{AssetValidator,DraftValidator,DraftGraph}.php, T/schemas/v2/, T/`ASSET_REQUIREMENTS.md`, Skill `audio-erzeugen`. Medien brauchen Sitzung und Weltzugriff ([ADR-029](../../../decisions/029-geschuetzte-auslieferung.md)).

## Umsetzung

- [x] Schema, Typen, Medienrollen und Referenz für `music_asset_id` an `world`, `area`, `mission`, `base.city` und für `world.sounds` mit der geschlossenen Menge aus dem Kontrakt.
- [x] `A/services/music.service.ts`: ein Stück zur Zeit, Endlosschleife, 1,5 Sekunden Überblendung beim Wechsel der engsten Angabe. Gleiche Musik läuft über den Bildschirmwechsel hinweg weiter. Start erst nach der ersten Berührung, Pause bei verdecktem Tab.
- [x] Beim Vorlesen sinkt die Musik auf 25 Prozent und steigt danach wieder, Geräusche auf die Hälfte.
- [x] `game-sound.service.ts` spielt Dateien aus `world.sounds` über den vorhandenen `AudioContext`, höchstens vier zugleich, dasselbe Geräusch frühestens nach 60 Millisekunden erneut. Ohne Datei klingt ein kurzer erzeugter Ton nur bei `collect`, `gate_right`, `gate_wrong` und `mission_done`.
- [x] Menü: Schalter Musik und Ton getrennt, je Gerät gemerkt. „Ton“ aus schaltet alles stumm, auch das Vorlesen.
- [x] `ASSET_REQUIREMENTS.md`: Musik mp3, 60 bis 180 Sekunden, nahtlose Schleife, 128 Kilobit, ein einheitlicher Pegel von −18 LUFS. Geräusche mp3 bis 2 Sekunden. Rezept mit ACE-Step und Stable Audio, Sascha hört jede Probe vor dem Einbau.

## Abnahmekriterien

- [x] Karte, Klettern und Stadt mit eigener Musik gehen weich ineinander über, ohne Doppelspiel bei schnellem Wechsel.
- [ ] Jeder vorgelesene Satz ist über der Musik zu verstehen.
- [x] Gesperrtes Abspielen beim ersten Laden führt weder zu einer Fehlermeldung noch zu einem späteren Startversatz.
- [x] Eine Welt ohne Musik und Geräusche bleibt spielbar und still. `npm run lint`, `npm run build`, `composer lint` und `tools/m3/run.sh` bestehen.

## Report-Back

Abgeschlossen am 25.12.2026. Die Engine kann Musik und Geräusche, **Klangdateien bringt noch keine Welt mit**: erzeugt wurde nichts, weil Sascha jede Probe vor dem Einbau hört.

**Gebaut:** `music_asset_id` an Welt, Gebiet und Mission (Stadt gab es schon) und `world.sounds` im Schema, in der Entwurfsprüfung, in der Spieler-API und in `upgrade_world`. Ein Musikdienst mit zwei Abspielern für die Überblendung, Geräusche über denselben `AudioContext`, Schalter „Musik“ im Menü. Die Aufrufe sitzen in Klettern, Stadt, Atelier, Missionsabschluss und an Haupt- und Rundknöpfen (`tap`).

**Abweichungen und Festlegungen:**

- Zusätzliche Dateien: `services/audio-output.service.ts` (ein `AudioContext` ab der ersten Berührung), `services/route-scene.service.ts` (Welt der aktuellen Route, auch vom Weltkleid genutzt), `services/music.rules.ts`.
- Das Atelier spielt wie die Stadt `base.city.music_asset_id`, sonst die Musik der Welt. Außerhalb einer Welt ist es still.
- Während eine Mission lädt, läuft das bisherige Stück weiter.
- „Musik“ wird unter eigenem Browser-Schlüssel gemerkt, „Ton“ aus schaltet auch die Musik stumm.
- `order_ready` klingt nur, wenn der Auftrag bei offener Stadt fertig wird.

**Geprüft:** `npm run lint`, `npm run build` (nur die zwei bekannten Stil-Budget-Warnungen in unberührten Dateien), `composer lint`, `tools/m3/run.sh` sind grün. Edge gegen nachgebildete API-Antworten: kein Ton vor der ersten Berührung, Überblendung Welt → Gebiet → Stadt → Mission, schneller Wechsel ohne drittes Stück, Absenken beim Vorlesen und zurück, Pause bei verdecktem Tab, beide Schalter, Welt ohne Klang ohne Anfragen und Fehler, fehlende Datei ohne Spielabbruch. Lokale Autorenprüfung: `upgrade_world` mit Musik und Geräuschen bis zur Spieler-API, unbekanntes Ereignis und falsche Medienrolle abgelehnt.

**Offen (Phase 17):** Hörprobe, ob vorgelesene Sätze über der Musik verständlich sind (darum ist das zweite Kriterium nicht abgehakt). Echtes Touch-Gerät und iOS. Die MP3-Schleife kann am Übergang eine kurze Lücke haben. Die Geräusch-Aufrufe in Klettern, Stadt, Atelier und beim Missionsabschluss sind nur durch Typecheck und Lint belegt, nicht im Browser ausgelöst.
