# 6 – Laternenhof-Bilder und erste Auslieferung

## Kontext

[Vertrag und Abnahme](README.md), [Gestaltung](artifacts/gestaltung.md) und die drei Bildvorlagen aus dem Stationsauftrag, [Beispielwelt](../../../../data/_authoring/examples/laternenhof/README.md), [Bildwege](../../../../data/_authoring/image-prompts/GENERATING.md), Skills `flux2-bilder`, `krea2-bilder`, `vertonung`, [Sicherung](../../../operations/backup.md), Report-Backs der Phasen 2 bis 5. Bildstil wörtlich aus `art_style`. Welt per Questoria-MCP als Entwurf bearbeiten, Medien außerhalb von Git, Herkunft in `medien.json`.

## Arbeit und Abnahme

- [x] Weltinsel 1024 × 1024, freigestellt: Hof in leichter Aufsicht auf runder Pflasterscheibe mit Weg-Ring, Kupferturm, Fachwerkhäuser mit warmen Fenstern, Laternen, Wäscheleine, Katze. Als `galaxy_entry.cover`. Mindestens drei Fassungen erzeugen, die detailreichste mit sauberem Rand wählen.
- [x] Logo „Laternenhof“ als freigestellter Schriftzug (`galaxy_entry.logo`), Beschreibung in einem Satz samt Aufnahme.
- [x] Zwei Kapitelbilder 1024 × 1536 (Hof, Turm und Dächer), Motiv im oberen Dreiviertel ruhig lesbar, als `stages[].illustration`. Stimmungsbild der Kapitelauswahl aus dem vorhandenen Panorama prüfen, sonst neu.
- [x] Knotenbilder 1024 × 1024 für die drei Level mit klarem Motiv, das auch 80 px groß erkennbar ist. `kind` setzen: Turm ist `boss`.
- [x] Vorlage (`laternenhof.json`, `medien.json`, README) und Entwurf nachziehen; `validate_draft` Stufe `full` ohne Blocker.
- [x] Ausliefern: offene Punkte aus den Report-Backs prüfen, `deploy.cmd backup`, Gesamtdeploy, `submit_for_review`, `publish_release`. Sichtbarkeit unverändert privat. Danach Katalog, Welt und Medien auf questoria.info per Skript abrufen; Spielstände aus der Sicherung weiterhin lesbar.
- [x] Sascha die drei Bildschirme auf dem Telefon ansehen lassen (Auswahlfrage mit Freitext). Seine Punkte vor dem Phasenende beheben und erneut ausliefern.

## Report-Back

Abgeschlossen am 27.12.2026. Weltinsel (drei Fassungen), Logo, zwei Kapitelbilder, drei Knotenbilder, Beschreibung mit Aufnahme und die sechs Kachelverweise liegen in Vorlage und Welt, der Turm ist Boss-Knoten. Ausgeliefert nach `deploy.cmd backup` (Sicherung `2026-12-27_0943`), die Welt bleibt privat. Aktives Release ist `8f13cf347e847c3ced6fdc3bb9f417b4`, darin auch Glims kleinere, gespiegelte Dialogfigur. Sascha hat den Stand mit „Passt, abschließen“ freigegeben.

Nach Saschas Rückmeldungen geändert: Galaxie, Kapitelauswahl und Pfad nutzen in jeder Welt die Questoria-Farben vor dem Weltraum statt des Weltlooks ([ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)). Freie Plätze der Galaxie zeigen Planeten. Meldungen im Klettern und das Kartenpanel im Hochformat verdecken nichts mehr. Zusätzlich behoben: `upsert_area` konnte eingebettete Karten nicht überschreiben.

Prüfstand: Lint und Build grün, Bildschirmfotos gegen eine API-Attrappe. Kein Gerätetest durch die Umsetzung. Nach dem Deploy per Skript ohne Sitzung geprüft (Zustandsprüfung, Platzhalterbild, Katalog lehnt ab), Katalog, Welt und Medien mit Sitzung nicht per Skript abgerufen. Der Spielstand in der Sicherung ist lesbar (Version 4); ob eine laufende Mission eines alten Stands neu beginnt, ist in der App nicht geprüft. Der Hinweis „Deine Stadt hilft“ wurde in keiner Probe ausgelöst.
