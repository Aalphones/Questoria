# Phase 5 · Jump and Run: Bilder, Ton und Hilfe

## Kontext

[Kontrakt](README.md#platformer), Punkt `look` · Ergebnis von Phase 4 samt Gerätebefund · `A/services/{content.service,game-sound.service}.ts`, T/`ASSET_REQUIREMENTS.md`, Skills `flux2-bilder` (Figur, Gegenstände) und `krea2-bilder` (Hintergründe), `docs/conventions/css.md`.

## Umsetzung

- [ ] Bilder vor dem Start laden, mit Fortschritt. Ein fehlendes oder defektes Bild fällt einzeln auf die gezeichnete Form zurück und hält das Spiel nicht auf.
- [ ] Figur 1,5 Kacheln hoch, Füße auf der Unterkante des Körpers, Blickrichtung durch Spiegeln. `run` wechselt im Takt der gelaufenen Strecke. Fehlt `run`, wippt das Standbild, fehlt `jump`, streckt es sich leicht.
- [ ] Hintergründe wandern je Ebene mit 20, 45 und 70 Prozent der Kamera und wiederholen sich waagerecht. Bei reduzierter Bewegung stehen sie still.
- [ ] Sichtbar machen: Haltepunkt erreicht, Schranke öffnet, Sammelstück fliegt zur Anzeige, Staub bei der Landung. Bei reduzierter Bewegung nur Zustandswechsel.
- [ ] `game-sound.service.ts` um `jump`, `collect`, `checkpoint`, `hurt`, `right`, `wrong` und `goal` erweitern, alle erzeugt und selbst entworfen. Während eine Frage gesprochen wird, sind sie halb so laut.
- [ ] Nach drei Rückläufen zwischen denselben Haltepunkten erscheint „Hilf mir rüber“ groß neben der Figur. Die Figur schwebt in einer Blase hinüber, bei reduzierter Bewegung wechselt sie direkt.
- [ ] `ASSET_REQUIREMENTS.md`: Figur 512 × 512 PNG, freigestellt, Blick nach rechts, Füße am unteren Rand, gleiche Größe in allen Bildern. Kacheln 256 × 256, `ground` und `platform` waagerecht nahtlos. Hintergründe 1920 × 1080, seitlich nahtlos. Dazu Bild-Prompts mit dem `art_style` der Welt.
- [ ] Beispielausstattung für die Kompassstation erzeugen: eigener Lotse (steht, vier Laufbilder, springt), sieben Kacheln, zwei Hintergründe. Jedes Bild ansehen. Passen die Laufbilder nach drei Anläufen nicht zusammen, mit Standbild weiterarbeiten und das in den Anforderungen festhalten.

## Abnahmekriterien

- [ ] Das Beispiellevel spielt mit voller Ausstattung, mit nur einem Standbild und ganz ohne Bilder.
- [ ] Figur und Körper passen zusammen: kein Schweben, kein Einsinken, kein Zittern an Wänden.
- [ ] Auf dem Gerät aus Phase 4 bleiben es mit voller Ausstattung mindestens 30 Bilder je Sekunde.
- [ ] Ton aus schaltet alles stumm, reduzierte Bewegung lässt keinen Hinweis weg. `npm run lint` und `npm run build` sind grün.

## Report-Back
