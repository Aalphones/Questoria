# 4 – Galaxie und Kapitelauswahl

## Kontext

[Vertrag und Abnahme](README.md), [Gestaltung](artifacts/gestaltung.md) samt den Bildvorlagen für Galaxie und Kapitelauswahl aus dem Stationsauftrag, [ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md), [Angular](../../../conventions/angular.md), [CSS](../../../conventions/css.md), [Schema](../../../../data/_authoring/JSON_SCHEMA_REFERENCE.md). Frontendpfade ab `frontend/src/app/`.

Bestand: `features/main-hub/main-hub.ts` lädt Katalog (`InstalledTheme` mit `galaxy_slot`, `cover`) und alle Weltkonfigurationen, filtert, sucht, wählt und springt über `resumePath` in die letzte Position. `ui/galaxy-canvas/` zeichnet Planeten auf einer endlosen Spirale. `features/map/map.ts` bedient heute Weltkarte (`/theme/:themeId/timeline`) und Gebietskarte zugleich; `routing/world-config.resolver.ts` leitet Welten mit einem Gebiet an der Weltkarte vorbei. Der Katalog reicht alle Felder von `galaxy_entry` durch (`backend/src/Services/ContentService.php::themes`).

## Arbeit und Abnahme

- [x] Gemeinsamer Nachtrahmen: Farb- und Schriftwerte als SCSS-Partial, Barlow Condensed (700, 800, kursiv) selbst gehostet, Komponenten `ui/night-bar/` (Kopfleiste), gelber Hauptknopf und `ui/trophy-icon/`. Gilt nur für die drei Ebenen.
- [x] `galaxy_entry` um `logo` (Bilddatei), `description` (Text) und `description_audio_path` (Aufnahme) erweitern, alle freiwillig: `data/_authoring/schemas/v2/content.schema.json`, `models/content.types.ts`, Medienprüfung im Backend (Rollen und Verweise wie bei `cover`), `JSON_SCHEMA_REFERENCE.md`. Keine neue Route.
- [x] Neue Komponente `ui/world-field/` (DOM, kein Canvas): Anordnung als reine Funktion aus `galaxy_slot` (Gruppen zu drei: erster Platz Mitte einer Spalte, zweiter und dritter oben und unten in der nächsten), bei wenig Welten mittig, sonst waagerecht ziehbar; Silhouetten auf freien Plätzen; Auswahlmarkierung, Abzeichen und Größen nach Gestaltung. Ohne `cover` eine neutrale Insel. Tastatur: Pfeile wechseln die Welt, Enter öffnet. Suche und Filter rücken die gewählte Welt ins Bild.
- [x] Fußfeld `features/main-hub/world-panel/`: Logo oder Name, Genre (`subject`), Trophäensumme (bewertete Missionen × 3, Stand aus `ProgressService.starsFor`), Beschreibung mit `qst-read-aloud-button`, kleiner „Mehr“-Knopf mit den heutigen Weltdetails, „Los geht's!“.
- [x] „Los geht's!“ und zweiter Tipp auf die Insel führen immer in die Kapitelauswahl, ohne Lernstufe zuerst über `level-select`. Der Sprung mitten in die letzte Position entfällt hier; ein begonnener Lauf wird beim Antippen seines Knotens wie heute fortgesetzt.
- [x] Neue Komponente `features/chapters/` auf `/theme/:themeId/timeline`: Etappen aus `arc_overview.stages` in Reihenfolge, Vorschaubild `illustration` (Hochformat, `object-fit: cover`), Hintergrund aus `arc_overview.tiles`, Zustände aus `progress.rules.ts` bzw. `progression.rules.ts` samt Begründung bei Sperre, Trophäenstand je Kapitel, „NEU“ ohne geschaffte Mission. Die Weiterleitung für Ein-Gebiet-Welten entfällt. Meldungen (`releaseNotice`) und der Sprung zur Stadt bleiben erreichbar.
- [x] Alte Weltkarten-Zweige in `features/map/` entfernen, alle Verweise auf `timeline` (Menü, Sammlung, Stadt, Atelier, Episode, Vorschau) prüfen. `ui/galaxy-canvas/` bleibt bis Phase 5, weil `ui/map-canvas` die Gesten daraus nutzt.
- [x] Typecheck, Lint, Build. Mit `tools/browser/` bei 844 × 390, 390 × 844 und 1280 × 800 fotografieren, je Bild neben die Vorlage legen und Abweichungen beheben, bis jeder Punkt der Gestaltung sichtbar erfüllt ist. Probe mit 1, 3 und 12 Welten (nachgebildete API). `docs/code-map.md` nachziehen.

## Report-Back

Abgeschlossen am 26.12.2026. Galaxie (`features/main-hub/`, `ui/world-field/`) und Kapitelauswahl (`features/chapters/`) sind nach den Bildvorlagen gebaut. Die Weltkarte in `features/map/` ist entfallen, ebenso die Weiterleitung für Ein-Gebiet-Welten und der Sprung in die letzte Position. `galaxy_entry` kennt freiwillig `logo`, `description` (bis 160 Zeichen) und `description_audio_path` in Schema, Typen, Medienprüfung und Autoren-Doku. Keine neue Route.

Geprüft: Lint, Typecheck im Build, Build, PHP-Lint. Fotos bei 844 × 390, 390 × 844 und 1280 × 800 mit 1, 3 und 12 Welten gegen eine API-Attrappe, dazu Bedienprobe (Pfeiltasten, Ziehen, Filter, Suche, Menü, „Mehr“, gesperrtes Kapitel, Weg zur Ortskarte und zurück) ohne Seitenfehler. Nicht geprüft: echtes Backend, echtes Touchgerät, reduzierte Bewegung. Kein Deploy.

Offen: Logo, Satz und Aufnahme des Laternenhofs sind noch nicht angelegt, bis dahin steht der Name im Fußfeld. Die Größenwarnungen für `main-hub.scss` und `chapters.scss` im Build bleiben.
