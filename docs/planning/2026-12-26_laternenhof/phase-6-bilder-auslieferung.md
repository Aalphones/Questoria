# 6 – Laternenhof-Bilder und erste Auslieferung

## Kontext

[Vertrag und Abnahme](README.md), [Gestaltung](artifacts/gestaltung.md) und die drei Bildvorlagen aus dem Stationsauftrag, [Beispielwelt](../../../data/_authoring/examples/laternenhof/README.md), [Bildwege](../../../data/_authoring/image-prompts/GENERATING.md), Skills `flux2-bilder`, `krea2-bilder`, `vertonung`, [Sicherung](../../operations/backup.md), Report-Backs der Phasen 2 bis 5. Bildstil wörtlich aus `art_style`. Welt per Questoria-MCP als Entwurf bearbeiten, Medien außerhalb von Git, Herkunft in `medien.json`.

## Arbeit und Abnahme

- [ ] Weltinsel 1024 × 1024, freigestellt: Hof in leichter Aufsicht auf runder Pflasterscheibe mit Weg-Ring, Kupferturm, Fachwerkhäuser mit warmen Fenstern, Laternen, Wäscheleine, Katze. Als `galaxy_entry.cover`. Mindestens drei Fassungen erzeugen, die detailreichste mit sauberem Rand wählen.
- [ ] Logo „Laternenhof“ als freigestellter Schriftzug (`galaxy_entry.logo`), Beschreibung in einem Satz samt Aufnahme.
- [ ] Zwei Kapitelbilder 1024 × 1536 (Hof, Turm und Dächer), Motiv im oberen Dreiviertel ruhig lesbar, als `stages[].illustration`. Stimmungsbild der Kapitelauswahl aus dem vorhandenen Panorama prüfen, sonst neu.
- [ ] Knotenbilder 1024 × 1024 für die drei Level mit klarem Motiv, das auch 80 px groß erkennbar ist. `kind` setzen: Turm ist `boss`.
- [ ] Vorlage (`laternenhof.json`, `medien.json`, README) und Entwurf nachziehen; `validate_draft` Stufe `full` ohne Blocker.
- [ ] Ausliefern: offene Punkte aus den Report-Backs prüfen, `deploy.cmd backup`, Gesamtdeploy, `submit_for_review`, `publish_release`. Sichtbarkeit unverändert privat. Danach Katalog, Welt und Medien auf questoria.info per Skript abrufen; Spielstände aus der Sicherung weiterhin lesbar.
- [ ] Sascha die drei Bildschirme auf dem Telefon ansehen lassen (Auswahlfrage mit Freitext). Seine Punkte vor dem Phasenende beheben und erneut ausliefern.

## Report-Back
