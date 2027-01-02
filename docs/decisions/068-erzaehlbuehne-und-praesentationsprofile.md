# 068 — Gemeinsame Erzählbühne und Präsentationsprofile

Status: teilweise umgesetzt (Phase 0 der Kapitelmechaniken, Stand 02.01.2027).

## Entscheidung

Die Erzählbühne besteht aus reinen Funktionen und zwei Verträgen, die Storybook, Dialog, Bildsuche, Interaktion und spätere Kapitelprofile teilen:

- `features/events/scene-media/stage.ts` besitzt Sortierung, Aktorsampler und Marken; `stage-clock.ts` besitzt die Szenenuhr mit Pause, Fortsetzen, Sprung und Wiederherstellen sowie `parallaxPan`. `scene-host.ts` hält je Bühne genau eine Uhr, Bildtakt, Bewegungswahl, Gestensperre der Kamera und den Resize-Abbruch. `SceneLayerView` läuft weiter an externer Uhr ohne eigenen zweiten Timer.
- `scene-layout.ts` beschreibt einen `MultiplanNode` (Sprite, Gruppe, Overlay) mit lokalen Grenzen, Anker, Transformationsmatrix und Inverser, Tiefe, Sichtbarkeit und Lebensdauer. Gebundene Zonen (`zone.object_id`) werden über dieselbe Inverse geprüft; ausgeblendete und dekorative Knoten fangen keine Eingabe. Platzierung arbeitet in tatsächlichen Pixeln nach sicheren Rändern, Text, Untertiteln und Steuerung: Pflichtziele zuerst, Dekoration fällt bei Kollision, sonst Platzwechsel, dann gemeldeter Konflikt. Pflichtaktionen erreichen ab 320 CSS-Pixeln kurzer Seite mindestens 44 × 44 Pixel.
- `scene-presets.ts` löst unveränderlich Engine → Komponente → Weltstil → Preset → Instanz auf. Nur freigegebene Stilfelder werden rekursiv überlagert, Listen ersetzt, fehlende Werte geerbt, `false` und `0` erhalten, `null` abgewiesen. Schutzflächen, Wertung, Berechtigungen und Physik sind als Stilfelder gesperrt. Jede aufgelöste Stufe nennt ihre Herkunft. Die 24 Presetnamen sind entweder eigene Presets oder Rezepte über ein Basispreset; je Komponente werden nur unterstützte Presets angeboten.
- `action-input.ts` regelt einen Besitzer je Aktion, Eingabesperre beim Moduswechsel und Neutralisierung bei Trennung oder Pause. Dialog und Interaktion beanspruchen ihre Aktion und geben sie beim Zerstören frei.
- `scene-session.ts` führt eine Sitzung über benachbarte Schritte eines Laufs (`SceneSessionKeeper` in `episode.ts`). Bestätigte Ausgaben werden je ID genau einmal gebucht; Wiederholung, Abbruch und Reload verdoppeln keine Marke.

## Schema und Serverprüfung

- `content.schema.json` bekommt `$defs.presentation` als Profilobjekt (`version: 1`, `preset`, optional `session_id`, `stage_ref`, `bindings`, `overrides`) und `$defs.presentation_world` mit versionierten Definitionen je Kategorie. Die bisherige Reveal-Darstellung heißt `$defs.presentation_reveal`.
- Unterstützte Ereignisse erlauben weiterhin ihre bisherige Zeichenkette (Dialog `classic|cinematic`, Mehrfachauswahl `scene|labels`, Reward `chest|booster|spotlight`, Storybook `book|cinematic`), zusätzlich das neue Objekt. Ohne Profil gilt der bisherige Ablauf.
- `$defs.storybook_stage` ist ein Alias auf `$defs.scene_stage`. `interaction_scene.scenes[]` trägt optional `stage` und `duration_ms`; bei aktiver Bühne bleibt `layers` die leere Liste. `actions[].zone.object_id` bindet eine Zone an ein Objekt derselben Szene.
- `PresentationRules` prüft doppelte ID-Version-Paare, fehlende oder falsche Elternreferenzen, Zyklen, Bindungskategorie, fehlende Bindungsziele, nicht unterstützte Presets je Ereignistyp und konkurrierende freie Legacy-Ebenen am JSON-Pfad. `CinematicStageRules::stage` ist die gemeinsame Bühnenprüfung für Storybook und Interaktionsszenen.
- `MechanicGuide` und `ContentSchemaCatalog` liefern die Profile aus `mechanics.json` in `get_schema` und `get_capabilities`; alte Schlüssel und die Ereignistypmenge bleiben.

## Folgen

- Bestehende Welten und Releases bleiben lesbar; keine Migration nötig.
- Die automatische Umstellung vorhandener Dialoge und Intros sowie die Vorschau der aufgelösten Werte im Autorenweg stehen noch aus.
- Canvas- und Layout-Anbindung der Kapitelprofile (3 bis 8) bauen auf diesen Verträgen auf und dürfen keine zweite Uhr oder eigene Preset-Zweige einführen.
