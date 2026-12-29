# Phase 0: Gebäude nach Grundfläche zeichnen, Pflaster ohne Naht

Entwicklungsauftrag `9580bba73ad6f56bf687afc23bcea6ec` auf questoria.info („Stadt-Renderer und Sprite-Import“). Vor der Arbeit mit `get_job_status` lesen: `description` und `acceptance` gelten vollständig, zusammen mit den Designregeln v12. Der Medienauftrag `a412488d775823b4e654308eda5805f4` (44 neue Sprites) wartet auf diese Phase und gehört nicht zu ihr. Die Phase hängt weder am Nachtatelier noch an Phase 1.

## Kontext

Lesen: `docs/decisions/053`, `060`; `features/base/city/city-painter.ts` (`boxOf` und alles, was `Drawn` nutzt: Zeichnen, Sichtbarkeit, Treffertest, Spiegelung, Baugerüst, Blasen), `city-ground.ts` (`pavedCells`, `paintHardGround`, Randstriche), `services/city-view.rules.ts`, `services/base-view.rules.ts`, `models/content.types.ts`, `data/_authoring/image-tools/{city_sprite,format_assets}.py`, `tools/worker/`, `data/_authoring/schemas/v2/content.schema.json`, `backend/src/Authoring/{CityRules,DraftValidator,AssetValidator}.php`, `data/_authoring/image-prompts/CITY.md`, `tools/city/probe.cjs`.

Heute: `boxOf` macht jedes Bild so breit wie die Raute der Grundfläche und legt die Unterkante auf die vordere Ecke. Dachüberhänge verkleinern damit das Haus, schmale Motive werden aufgeblasen, und der Freiraum unter dem Bild lässt Gebäude schweben.

## Schnittstelle

Neues optionales Feld `sprite_base` an jeder Stelle, die ein Stadt-Sprite nennt (neben `sprite_asset_id` und neben `ruin_sprite_asset_id`, dort `ruin_sprite_base`):

```ts
interface SpriteBase {
  readonly left: number;   // x der linken Ecke der Grundfläche, Anteil der Bildbreite
  readonly right: number;  // x der rechten Ecke, Anteil der Bildbreite, > left
  readonly front: number;  // y der vorderen Ecke, Anteil der Bildhöhe
}
```

Werte dürfen leicht außerhalb von 0..1 liegen (Grundfläche breiter als das beschnittene Bild, etwa bei schmaler Deko): erlaubt ist -2..3. Gezeichnet wird mit `breite = rautenbreite / (right - left)`, `höhe` nach Seitenverhältnis, `x = linkeEckeDerGrundfläche.x - left * breite`, `y = vordereEcke.y - front * höhe`. Die x-Lage der vorderen Ecke folgt aus `columns`×`rows`. Gespiegelt (nur quadratisch) gilt `left' = 1 - right`, `right' = 1 - left`. Ohne Feld zeichnet das Spiel wie bisher.

## Abnahmekriterien

- Mit `sprite_base` liegen die drei Bodenecken des Gebäudes auf den Ecken seiner Kacheln, bei 1×1, 2×2, 4×1 und 1×4, in jeder Zoomstufe, nach Versetzen und im Schatten beim Platzieren.
- Stufen eines Gebäudes mit gleicher Grundfläche wechseln ohne Sprung der Bodenecken.
- Ohne `sprite_base` sieht die Stadt aus wie vorher.
- `city_sprite.py` übernimmt die drei Bodenpunkte aus der Einstellungsdatei (Pixel des Rohbilds) oder schlägt sie aus der Unterkontur vor, schneidet bei bodenplattenfreien Motiven keinen Sockel ab, erhält Alpha und schreibt je Bild `sprite_base` als JSON neben die WebP. `share` (0..1, Vorgabe 1) verkleinert den Anteil der Grundfläche für schmale Deko.
- Die Vorprüfung bricht mit Grund ab: Kanten weichen mehr als 3° von der 2:1-Projektion ab, Seitenverhältnis passt nicht zu `columns`×`rows`, kein Alpha, Motiv am Bildrand abgeschnitten. Ein vorgeschlagener Punkt, der durchfällt, wird nie still verwendet.
- Das Sichtblatt zeigt je Bild die Zielraute und eine gemeinsame Türhöhe.
- Unter einem Gebäude neben einer Straße liegt deren Textur, neben einem Platz die Platztextur, mit derselben Lage, demselben Maßstab und ohne Kante oder Bordstein. Ohne Nachbarn bleibt der Untergrund wie heute ohne Straße. Texturen, Wasser und Ufer bleiben unverändert.
- Der Worker normalisiert neue Stadt-Sprites auf demselben Weg.
- Keine Änderung an Spielständen, Kachelfeldern, Preisen, Funktionen oder Inhalten von Welten.

## Checkliste

- [x] Auftrag übernehmen (`claim_job`); liefert die Warteschlange einen anderen Auftrag, diesen unbearbeitet zurücklegen und nichts daran ändern.
- [x] `SpriteBase` in `content.types.ts`, Schema, PHP-Prüfung, `JSON_SCHEMA_REFERENCE.md`; bis ins `CityThing` durchreichen.
- [x] Rechteck-Berechnung als reine Funktion neben `city-projection.ts`; `boxOf` nutzt sie.
- [x] Untergrund in `city-view.rules.ts` bzw. `city-ground.ts` nach der Nachbarregel.
- [x] `city_sprite.py`, Worker-Weg, `CITY.md`, `ASSET_REQUIREMENTS.md`.
- [x] Probe mit alten und neuen Bildern, 1×1, 2×2, 4×1, 1×4, drei Zoomstufen, 390×844 und 1366×800.
- [x] ADR (nächste freie Nummer, `docs/decisions/`), `docs/code-map.md`.
- [x] Ausliefern per `deploy.cmd`, Auftrag abschließen; im Ergebnis die Schnittstelle `sprite_base` und den Probeweg für `a412488d` nennen.

## Report-Back

29.12.2026, `03d0528`, auf questoria.info. Ausgeliefert hat das Deploy einer parallel laufenden Session, deren Stand meinen Commit enthielt.

- Die Rechteck-Funktion liegt in `features/base/city/city-sprite-box.ts`, die Punktprüfung in `image-tools/city_base.py`. Entscheidung: [ADR-061](../../../decisions/061-bodenanker-und-pflaster-aus-der-strasse.md).
- Probe lief auf einer Probeseite mit dem echten Zeichner und Testbildern, nicht in der angemeldeten App. Ein Worker-Auftrag mit `footprint` lief noch nicht von Anfang bis Ende.
- `footprint` gilt nur für `role: sprite`, `paving_asset_id` bleibt gültig und wirkungslos.
