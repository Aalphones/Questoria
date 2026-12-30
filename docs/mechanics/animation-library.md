# Wiederverwendbare Bewegungsassets

Die bisherige `animation` bleibt die klassische Bilderfolge, z. B. beim Jubel einer Figur. `motion` ist eine **eigene deklarative, wiederverwendbare Animation**, kein Video, Sprite oder hochgeladenes ausführbares Programm. Beide Arten können zusammen auf dasselbe Bild angewendet werden. Vorhandene Bilder und bestehende Posen bleiben unverändert.

## Creator- und Agentenablauf (MCP)

1. `search_animation_recipes` mit Suchwort aus Name/Tags (`query`, optional `cursor`, `limit` bis 50). Liefert eingebauten und registrierten globalen Bestand, nicht nur den einer Welt.
2. `get_animation_recipe` mit `motion_id`. Built-in-IDs (beispielsweise `builtin_float`, `builtin_pulse`, `builtin_spin`, `builtin_wobble`, `builtin_flight`, `builtin_rain`, `builtin_lightning`, `builtin_fade_in`, `builtin_impact`) sind weltweit sofort verwendbar. Für registrierte `motion_...` liefert der Aufruf eine vollständige `import_operation` (`upsert_content`, Art `motion`), die in `apply_changes` **einmal** in den eigenen Weltentwurf aufgenommen wird. Danach wird überall nur die ID verwendet. Die Kopie ist Teil des Releases; andere Welten oder eine Datenbankstörung ändern ein altes veröffentlichtes Spiel nicht.
3. Gibt es nichts Passendes, `get_schema(motion,2)` lesen und `register_animation_recipe` mit `recipe` aufrufen, ohne `id`. Dieser Schreibzugriff erfordert `assets:write`; Lesen erfordert `content:read`. Eine neue, medienfreie Definition wird dauerhaft im globalen DB-Katalog hinterlegt (Migration `056_motion_recipes.sql`); gleicher kanonischer Inhalt ergibt dieselbe ID und keinen zweiten Eintrag. Neue Fassungen erhalten neue IDs. Keine private Grafik, Datei, Voice, URL, CSS, JS oder sonstige Skripte registrieren. Die Rezepte sind ausdrücklich für andere Creator/Agenten sichtbar und benutzbar. Eine Welt wird beim Registrieren nicht verändert.

Beispiel für `register_animation_recipe`:

```json
{
  "recipe": {
    "name": "Sanftes Hin-und-her",
    "tags": ["sway", "ambient"],
    "duration_ms": 1800,
    "direction": "alternate",
    "iterations": "infinite",
    "easing": "ease_in_out",
    "tracks": [
      {"property":"rotate", "keys":[{"at":0,"value":-4},{"at":1,"value":4}]},
      {"property":"translate_y", "keys":[{"at":0,"value":0},{"at":1,"value":-3}]}
    ]
  }
}
```

Das Format hat 1–6 unterschiedliche Tracks, je 2–12 streng aufsteigende normierte Keyframes (0 bis 1), optionale Verzögerung, 100–20000ms Länge, 1–32 oder kontinuierliche Wiederholungen und normale/rückwärts/abwechselnde Richtung. Lineare und drei weiche Easing-Kurven sind zugelassen; wiederholte optische Veränderungen liegen mindestens 170ms auseinander. Die neutrale Pose bei reduzierter Bewegung bleibt lesbar und sichtbar. Regen ist ein wiederholter Bewegungspfad für Regentropfen-Sprites, Blitz ein einzelner weicher Lichtpuls, keine GPU-generierten Partikel oder schnell flackernden Vollbild-Effekte.

## Tatsächlich konsumierende Ansichten

- **Bildergeschichte:** `pages[].layers[].motion_id` auf jeder Bild-Ebene. Lokale Translation in Prozent der eigenen Bildgröße, Rotation, Skalierung, Deckkraft und Helligkeit. Ein existierender `fly_path` bleibt die Flugbahn; das Rezept kann dekorativ auf diese Ebene wirken. Kinomodus verwendet die bestehende Shot-Uhr und Parallax-Position. Klassisches Bilderbuch verwendet dieselbe generische `SceneLayerView` mit pausierbarer eigener visueller Uhr. Die Animation gibt keine Belohnung und verlängert keine Seite.
- **Strategiesimulation:** `units[].projectile_visual.motion_id`, `terrain.fortifications[].weapon.projectile_visual.motion_id`, `projectile_visual.area.motion_id`, `development.abilities[].visual.motion_id`. Flugdauer, Trefferposition, Sicht, Radius, Kosten und Schaden kommen weiterhin allein aus der Simulation. Bewegungsrezept bewegt eine Flug- oder Flächengrafik nicht von der legalen Bahn/Fläche weg; nur lokale grafische Skalierung, Deckkraft, Rotation (Sprite) und Helligkeit werden benutzt. Beam-Darstellung nutzt Deckkraft/Helligkeit; Nahkampf bleibt bestehende eigene Bewegungslogik, `motion_id` auf dem Nahkampf-Projectile ist ausdrücklich nicht zulässig. Keine frei verschiebbare Spiel-Hitbox.
- **Gemeinsame Erweiterungs-API:** `services/motion/motion.ts` liefert `resolveMotion(id, context.motionCatalog)`, `sampleMotion(recipe, elapsedMs, reducedMotion)` und `motionTransform(pose)`. Ein Feature kann diese API mit seiner eigenen vorhandenen Spiel-/Präsentationsuhr verwenden, ohne Regeln zu ändern. Die `SceneLayerView` kann zusätzlich an andere vorab geprüfte dekorative Ebenen angebunden werden. Nicht automatisch alle Spieltypen oder animierten Gegner mit neuen Daten versehen, solange ihr Presenter und fachlicher Einsatz noch nicht implementiert sind; die ersten zwei Verbraucher sind real angebunden. Ein allgemeines Animation-Authoring-UI und andere Eventtypen sind spätere konkrete Adaptationen, nicht notwendige Voraussetzungen für die MCP-Bibliothek.

## Technische Prüfungen

`node tools/motion/probe.cjs` prüft die Parität der gemeinsamen Built-ins, Grenzwerte, Kurven/Direction/Loops, reduzierte Bewegung, Story-Layer und unveränderte Strategie-Flugbahn. `php tools/motion/probe.php` prüft Schema, stabile Kennung, unzulässige Rezepte und Verweise, Import/Release-Projektion, MCP-Rechte sowie bei PDO-SQLite eine echte lokale Dateidatenbank (Registrierung, neuer DAO, idempotenter erneuter Aufruf, globale Suche und Pagination). Die produktive SQL-Migration ist MySQL/InnoDB und wird erst beim Rollout angewandt. Keine Live-Registrierung oder manuelle Spielprobe.
