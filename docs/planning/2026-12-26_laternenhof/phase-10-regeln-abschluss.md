# 10 – Regeln festschreiben, ausliefern, abschließen

## Kontext

[Vertrag und Abnahme](README.md), [ADR-057](../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md), [Gestaltung](artifacts/gestaltung.md), alle Report-Backs und [Befunde](FINDINGS.md), `~/.claude/knowledge/topics/regeldateien.md` vor jeder Regeländerung, [Sicherung](../../operations/backup.md).

## Arbeit und Abnahme

- [ ] `AGENTS.md`: neue Critical Rule „Jede Welt wird über Galaxie, Kapitelauswahl und Kapitelpfad betreten (ADR-057)“ mit den Pflichtbildern; Regel 7 auf den neuen Stand (Lage von Etappen und Knoten berechnet das Spiel).
- [ ] Gestaltung nach `docs/design/` übernehmen (ohne die fremden Bildschirmfotos), ADR-057 und `docs/design/README.md` darauf verweisen.
- [ ] Autorenregeln unter `data/_authoring/`: `LLM_WORLD_BUILDER_PROMPT.md`, `ASSET_REQUIREMENTS.md`, `JSON_SCHEMA_REFERENCE.md`, `README.md`, neue Vorlage `image-prompts/WORLD_SCREENS.md` (Weltinsel, Logo, Kapitelbild, Knotenbild mit festen Maßen und Blickwinkel); `image-prompts/MAPS.md` als für Welt- und Gebietskarten abgelöst kennzeichnen. Pflicht je Welt: Insel, Logo, Beschreibung mit Aufnahme, je Kapitel ein Hochformatbild und mindestens drei Hauptmissionen mit Knotenbild, die letzte als `boss`, mindestens eine Truhe.
- [ ] `docs/glossary.md`, `docs/code-map.md`. Leitfäden auf dem Server: `list_guides`, betroffene mit `propose_guide_change` ändern und freigeben, weil Sascha das Muster verbindlich verlangt hat.
- [ ] Nachtatelier an das Muster anpassen: in `docs/planning/2026-12-22_nachtatelier-kapitel-1/` Befund eintragen und die Phasen zu Welt, Karte und Missionen auf Kapitel und Knoten umschreiben.
- [ ] `deploy.cmd backup`, Gesamtdeploy, Entwurf einreichen und veröffentlichen, Abruf auf questoria.info prüfen. Abnahmekriterien der README einzeln belegen, offene benennen, Plan archivieren, `STATE.md` nachziehen.

## Report-Back
