# 10 – Regeln festschreiben, ausliefern, abschließen

## Kontext

[Vertrag und Abnahme](README.md), [ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md), [Gestaltung](artifacts/gestaltung.md), alle Report-Backs und [Befunde](FINDINGS.md), `~/.claude/knowledge/topics/regeldateien.md` vor jeder Regeländerung, [Sicherung](../../../operations/backup.md).

## Arbeit und Abnahme

- [x] `AGENTS.md`: neue Critical Rule „Jede Welt wird über Galaxie, Kapitelauswahl und Kapitelpfad betreten (ADR-057)“ mit den Pflichtbildern; Regel 7 auf den neuen Stand (Lage von Etappen und Knoten berechnet das Spiel).
- [x] Gestaltung nach `docs/design/` übernehmen (ohne die fremden Bildschirmfotos), ADR-057 und `docs/design/README.md` darauf verweisen.
- [x] Autorenregeln unter `data/_authoring/`: `LLM_WORLD_BUILDER_PROMPT.md`, `ASSET_REQUIREMENTS.md`, `JSON_SCHEMA_REFERENCE.md`, `README.md`, neue Vorlage `image-prompts/WORLD_SCREENS.md` (Weltinsel, Logo, Kapitelbild, Knotenbild mit festen Maßen und Blickwinkel); `image-prompts/MAPS.md` als für Welt- und Gebietskarten abgelöst kennzeichnen. Pflicht je Welt: Insel, Logo, Beschreibung mit Aufnahme, je Kapitel ein Hochformatbild und mindestens drei Hauptmissionen mit Knotenbild, die letzte als `boss`, mindestens eine Truhe.
- [x] `docs/glossary.md`, `docs/code-map.md`. Leitfäden auf dem Server: `list_guides`, betroffene mit `propose_guide_change` ändern und freigeben, weil Sascha das Muster verbindlich verlangt hat.
- [x] Nachtatelier an das Muster anpassen: in `docs/archive/2026-12/2026-12-22_nachtatelier-kapitel-1/` Befund eintragen und die Phasen zu Welt, Karte und Missionen auf Kapitel und Knoten umschreiben.
- [x] Gesamtdeploy, Entwurf einreichen und veröffentlichen, Abruf auf questoria.info prüfen. Abnahmekriterien der README einzeln belegen, offene benennen, Plan archivieren, `STATE.md` nachziehen.

## Report-Back

Alle sechs Arbeitspunkte sind erledigt. Regeln stehen in `AGENTS.md` (Regel 7 und neue Regel 11), den Autorenregeln unter `data/_authoring/` samt [WORLD_SCREENS.md](../../../../data/_authoring/image-prompts/WORLD_SCREENS.md) und [docs/design/ebenen.md](../../../design/ebenen.md). Die Server-Leitfäden sind geändert und freigegeben: Designregeln Version 7, Ablauf Version 6, Konzeptvorlage Version 5. Das Nachtatelier ist auf Kapitel und Knoten umgeschrieben.

Die zwölf Trophäenpakete hängen an sechs Missionen. Release `4608e1187573f22a5f5fca2115b61814` ist aktiv und privat, Vollprüfung ohne Blocker; außer den zwölf Verweisen entsprechen alle 14 Missionen dem Vorgänger `cc9016e33f2b36f5056ca118205fd229`. Vorher gesichert (`2026-12-27_2335`, Datenbank und 12.612 Dateien geprüft). Gesamtdeploy: alle 96 Dateien der Oberfläche entsprechen dem Build, `/api/health` meldet eine Datenbankverbindung.

Ein erster Sicherungslauf wurde am Zeitlimit abgebrochen; der unvollständige Ordner `2026-12-27_2254` liegt noch neben den Sicherungen. Keine angemeldete Ansicht und kein Gerät geprüft. Stand der Abnahme je Kriterium in der [README](README.md#abnahmekriterien-für-das-gesamtergebnis).
