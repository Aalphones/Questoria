# 1 – Vom Planeten in den Hof

## Kontext

[Vertrag und Abnahme](README.md), [Konventionen](../../../conventions/angular.md), [Stil](../../../conventions/css.md), [Autorenbeispiel](../../../../data/_authoring/examples/laternenhof/README.md). Pfade zum Spiel ab `frontend/src/app/`. Der Release hat keinen `galaxy_entry`. Die Galaxie blendet den Namen des aktiven Planeten aus. Die Welt liefert bereits Gebietsbilder, die Karte zeigt an diesen Stellen Statussymbole. Die Auswahl des aktiven Ziels und die farbige Aufdeckung vermitteln Fortschritt und bleiben erhalten.

## Arbeit und Abnahme

- [x] Mit bestehendem Stilsatz ein quadratisches Planetenbild erzeugen. Das Motiv zeigt den Hof als kleine bewohnte Kugel mit Kupferturm und warmen Fenstern, mit Platz für den runden Beschnitt. Am Eintrag `galaxy_entry` Titel, Weltkennung und Cover setzen. In `ui/galaxy-canvas/galaxy-renderer.ts` den Namen auch für die aktive Welt oberhalb des Planeten in Bildschirmgröße lesbar zeichnen. Fokus und Auswahlring bleiben sichtbar.
- [x] Ein zusammenhängendes weites Panorama mit Flussbiegung, kleinen Dächern im Vordergrund, Brücken und fernem Turm über mehreren Hügelzügen erzeugen. Passende quadratische Kacheln aus demselben Panorama ableiten, bündig in `arc_overview.tiles` anordnen. Hof und Turm auf getrennten Bildteilen an ihren Orten verankern. Illustration und lesbares Namensschild über jedem Ziel. Auch die Ortskarten verwenden die vorhandenen Illustrationen. In `features/map/map.ts`, Vorlage und Styles die Daten bis zum Marker führen. Schloss, Sterne, aktives Ziel und optionale Orte bleiben unterscheidbar.
- [x] In `ui/map-canvas/map-canvas.ts` und `ui/galaxy-canvas/galaxy-gestures.ts` die Gestenlogik über eine gemeinsame Kameraschnittstelle verwenden. Ziehen mit Auslauf, Pinch und Mausrad am Zeiger, Doppelklick zum Zurücksetzen, vorhandene Zoomknöpfe und Tastatur erhalten. Kamera auf Karte begrenzen, bei reduzierter Bewegung ohne Auslauf. Ein Wischen auf dem Ziel startet kein Level. Beim Einstieg ist der aktuelle Ort samt Umgebung zu sehen. Bei voller Übersicht überdecken sich die beiden Namen nicht.
- [x] Auf jeder Gebietskarte neben dem Menü eine sichtbare Pfeiltaste „Weltkarte“ als direkten Router-Link einbauen. Sie funktioniert auch nach einem Direktaufruf. Stadt, Vorräte und Weiter-Schaltfläche dürfen sie auf schmalen Geräten nicht verdecken.
- [x] `data/_authoring/examples/laternenhof/{laternenhof,medien}.json`, Entwurf und `docs/code-map.md` nachziehen. Im Browser beide Kartenebenen samt Rückweg ansehen, Einstieg mit gesperrtem und geöffnetem Turm vergleichen.

## Report-Back

**Status** complete · 26.12.2026

Der Planet trägt den Weltnamen über dem Auswahlring. Aus einem gemalten Panorama von 2048 × 1024 Pixeln entstanden zwei bündige Kacheln. Der Hof behält die bisherige Kachelkennung. Die Ziele zeigen Namen, Bilder und Status. Auf beiden Ortskarten führt „Weltkarte“ auch nach einem Direktaufruf zurück. Für Welten mit einem Gebiet überspringt der ausdrückliche Rückweg die sonst automatische Weiterleitung.

Die drei Karten verwenden dieselben Zeigergesten. Nur die Galaxie bleibt unbegrenzt. Beim Wischen greift die Klicksperre auch auf Links, bei reduzierter Bewegung entfällt der Auslauf. Die Kachelkarte folgt beim Zoomen direkt der Kamera. Der frühere CSS-Übergang für die Welt lief dem Größenwechsel der Marken hinterher.

**Privater Entwurf** vom aktiven Release abgeleitet. Die über Medien auffindbaren bisherigen Entwürfe blieben unberührt. Zwei neue Objekte ergänzen den Galaxieeintrag und die Übersicht. Der Server übernimmt die separate Übersicht bei der Vollprüfung in das Weltobjekt. Der Vergleich meldet keine entfernten oder geänderten Bestandsobjekte und keine Spielstandrisiken. Vollprüfung ohne Blocker oder Warnungen. Keine Aktivierung, kein Deploy.

**Prüfungen** Typecheck, Angular-Lint, Produktionsbuild, PHP-Syntax und PHP-Stil bestanden. Die Vorlage ergibt 41 Objekte ohne Warnung in der Graphprüfung. Alle 96 Medien sind lokal vorhanden. Die drei neuen Bilder stimmen nach der Serverkodierung mit dem Entwurf überein.

**Browser** Lokaler Build mit Spieleransicht der Vorlage, nachgebildeter API und zwei Spielständen bei 320 × 640, 390 × 844, 667 × 375, 844 × 390 und 1280 × 800. Geprüft wurden beide Gebiete, die Übersicht mit geschlossenem und offenem Turm, Direktaufruf und Rückweg, außerdem ein Einzelgebiet. Ziehen, Auslauf und seine Abschaltung, Wischen über ein Missionsziel, Mausrad, Pinch, Doppelklick, Zoomknöpfe und Tastatur funktionierten. Axe meldete bei 390 × 844 auf Galaxie, Übersicht und Hof keine Verstöße. Die Probe deckte eine verdeckte Klickfläche, eine Kachelnaht und abgeschnittene Schilder auf. Alle drei wurden korrigiert und erneut angesehen.

**Offen** Echtes Touchgerät und angemeldete Servervorschau mit dem neuen Frontend. Bei neun älteren Bildern weichen die Prüfsummen nach lokaler Neukodierung ab. Ein Pixelvergleich war über die verfügbaren MCP-Metadaten nicht möglich.
