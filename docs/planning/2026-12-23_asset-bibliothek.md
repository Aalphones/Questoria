# Gemeinsame Asset-Bibliothek

**Stand:** geparkt, nicht ausgeplant.
**Auslöser zum Ausplanen:** das erste selbst angepasste 3D-Modell ist fertig.

## Ziel

Aufwendige Medien wie 3D-Figuren und Gebäude liegen in Questoria so, dass andere Welten und spätere Agenten sie finden, übernehmen und anpassen können.

## Ausgangslage

Jedes Medium gehört heute zu genau einer Welt, die Suche (`search_assets`) zeigt nur deren Bestand. Eine Bibliothek über Welten hinweg ist ein Ausbau der Autorenebene.

## Bis dahin: Ablage in Drive

Freie Pakete und selbst angepasste Stücke (`eigene/`) liegen in `Meine Ablage/U105_Questoria/asset-bibliothek`, der Katalog ist für Agenten in der Bibliothek des Verwalters unter `_vault/spiel-assets/` durchsuchbar.

## Zuschnitt

- In die Bibliothek innerhalb von Questoria kommen selbst angepasste Stücke. Unveränderte freie Pakete bleiben draußen, sie liegen in Drive (siehe [Quellenliste](../../data/_authoring/ASSET_SOURCES.md)).
- Je Eintrag: Vorschaubild, Herkunft, Lizenz, Stilsatz, spielfertige Datei und bearbeitbare Blender-Datei.
- Anpassen erzeugt eine neue Variante mit Verweis auf die Vorlage. Der bestehende Eintrag und veröffentlichte Releases ändern sich nicht.
- Bearbeitet wird lokal (Blender), der Server speichert und liefert nur aus.
- Andere Creator sehen einen Eintrag erst, wenn der Urheber ihn ausdrücklich freigibt. Vorschaubilder und Dateien sind wie alle Medien nur mit Anmeldung abrufbar.

## Beim Ausplanen zu klären

- Wie Rechte und Namensnennung bei Varianten weitergegeben werden ([ADR-028](../decisions/028-besitz-rechte-und-beitraege.md)).
- Ob Blender-Dateien auf den Server gehören oder dort nur die spielfertige Fassung liegt: Speicherplatz und Upload-Grenzen messen.
- Welche MCP-Werkzeuge Suchen, Übernehmen und Ablegen einer Variante tragen.
