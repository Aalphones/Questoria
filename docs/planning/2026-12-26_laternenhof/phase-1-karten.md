# 1 – Vom Planeten in den Hof

## Kontext

[Vertrag und Abnahme](README.md), [Konventionen](../../conventions/angular.md), [Stil](../../conventions/css.md), [Autorenbeispiel](../../../data/_authoring/examples/laternenhof/README.md). Pfade zum Spiel ab `frontend/src/app/`. Der Release hat keinen `galaxy_entry`. Die Galaxie blendet den Namen des aktiven Planeten aus. Die Welt liefert bereits Gebietsbilder, die Karte zeigt an diesen Stellen Statussymbole. Die Auswahl des aktiven Ziels und die farbige Aufdeckung vermitteln Fortschritt und bleiben erhalten.

## Arbeit und Abnahme

- [ ] Mit bestehendem Stilsatz ein quadratisches Planetenbild erzeugen. Das Motiv zeigt den Hof als kleine bewohnte Kugel mit Kupferturm und warmen Fenstern, mit Platz für den runden Beschnitt. Am Eintrag `galaxy_entry` Titel, Weltkennung und Cover setzen. In `ui/galaxy-canvas/galaxy-renderer.ts` den Namen auch für die aktive Welt oberhalb des Planeten in Bildschirmgröße lesbar zeichnen. Fokus und Auswahlring bleiben sichtbar.
- [ ] Ein zusammenhängendes weites Panorama mit Flussbiegung, kleinen Dächern im Vordergrund, Brücken und fernem Turm über mehreren Hügelzügen erzeugen. Passende quadratische Kacheln aus demselben Panorama ableiten, bündig in `arc_overview.tiles` anordnen. Hof und Turm auf getrennten Bildteilen an ihren Orten verankern. Illustration und lesbares Namensschild über jedem Ziel. Auch die Ortskarten verwenden die vorhandenen Illustrationen. In `features/map/map.ts`, Vorlage und Styles die Daten bis zum Marker führen. Schloss, Sterne, aktives Ziel und optionale Orte bleiben unterscheidbar.
- [ ] In `ui/map-canvas/map-canvas.ts` und `ui/galaxy-canvas/galaxy-gestures.ts` die Gestenlogik über eine gemeinsame Kameraschnittstelle verwenden. Ziehen mit Auslauf, Pinch und Mausrad am Zeiger, Doppelklick zum Zurücksetzen, vorhandene Zoomknöpfe und Tastatur erhalten. Kamera auf Karte begrenzen, bei reduzierter Bewegung ohne Auslauf. Ein Wischen auf dem Ziel startet kein Level. Beim Einstieg ist der aktuelle Ort samt Umgebung zu sehen. Bei voller Übersicht überdecken sich die beiden Namen nicht.
- [ ] Auf jeder Gebietskarte neben dem Menü eine sichtbare Pfeiltaste „Weltkarte“ als direkten Router-Link einbauen. Sie funktioniert auch nach einem Direktaufruf. Stadt, Vorräte und Weiter-Schaltfläche dürfen sie auf schmalen Geräten nicht verdecken.
- [ ] `data/_authoring/examples/laternenhof/{laternenhof,medien}.json`, Entwurf und `docs/code-map.md` nachziehen. Im Browser beide Kartenebenen samt Rückweg ansehen, Einstieg mit gesperrtem und geöffnetem Turm vergleichen.

## Report-Back
