# 1 · Spielstand und Karten prüfen

## Kontext

[Gemeinsamer Vertrag](README.md) und STATE.md, docs/code-map.md, data/_authoring/JSON_SCHEMA_REFERENCE.md, frontend/src/app/services/savegame.service.ts

## Arbeitsschritte

- [x] Drive-Ordner `pokemon` lesend mit Schema und ContentService abgleichen. Episoden, Eventtypen und Medien inventarisieren. Neutrale Miniwelt mit Karte und Episode unter `tools/m0/fixtures/` isoliert laden. Keine echten Inhalte kopieren.
- [x] Mit Testprofil anmelden, Galaxie ziehen, zoomen und zentrieren. Lernstufe, Nebel, Marker, Legende, Minikarte, Tastatur und reduzierte Bewegung im Desktopbrowser und in Mobil-Emulation prüfen. Episode abschließen und neu laden.
- [x] Prüfweg und Befunde unten dokumentieren. Folgeaufgaben in FINDINGS.md zuordnen.

## Abnahme

Miniwelt lädt. Fortschritt bleibt auf beiden Geräten erhalten. Offene Kartenchecks aus STATE.md einzeln bewerten und blockierende Fehler priorisieren.

## Report-Back

### Bestand am 14.12.2026

Der Hub registriert `pokemon`. Der PHP-ContentService liest die Welt und alle 13 Episoden sowie alle 12 ausgelagerten Events. Die Welt enthält drei Lernstufen (`jungtrainer`, `trainer`, `arenaleiter`), zwei Etappen, fünf Kacheln über beide Kartenebenen und 14 Ortsmarker. IDs, Verweise von der Karte zur Episode, Eventtypen, Lernstufenvarianten der referenzierten Events und Kartenrouten stimmen in den geprüften Feldern überein.

| Bereich | Inventar |
|---|---|
| Alabastia und Route 1 | `ep_alabastia_rivale` (1), `ep_alabastia_start` (5), `ep_alabastia_zuhause` (1), `ep_route_1_markt` (3), `ep_route_1_wiese` (6), `ep_route_1_wildgras` (3) |
| Vertania und Wald | `ep_vertania_center` (1), `ep_vertania_markt` (3), `ep_vertania_wald` (8), `ep_vertania_wald_ausgang` (3), `ep_vertania_wald_gegenstand` (3), `ep_vertania_wald_kaefersammler` (3), `ep_vertania_wohnhaus` (3) |
| 43 Eventschritte | 23 Dialoge, 6 Multiple Choice, 4 Wort-Bild-Paare, 3 Bildsuchen, je 2 Zahlenstrahlen, Sortieraufgaben und Belohnungen, 1 Fangspiel |
| 242 Medien | 145 MP3, 85 PNG, 12 WebP. Nach Verwendung 32 Antwortbilder, 22 Kartenbilder, 22 Sprites, 6 Sammelkarten, 5 Dateien unter `backgrounds/`, 4 Erfolgsbilder, 3 Lernstufenbilder, 2 Requisiten und 1 Cover, dazu die MP3. |

**Priorität 1 für die Pokémon-Freigabe.** Zehn Episoden verweisen auf eine fehlende Datei unter `backgrounds/`: `alabastia_rivale.webp`, `alabastia_zuhause.webp`, `route_1_markt.webp`, `route_1_wildgras.webp`, `vertania_center.webp`, `vertania_markt.webp`, `vertania_wohnhaus.webp`, `vertania_wald_ausgang.webp`, `vertania_wald_gegenstand.webp` und `vertania_wald_kaefersammler.webp`. Der Bildschirm setzt bei einem Bildfehler den Dateinamen als Platzhalter ein.

### Lokaler Durchlauf

Windows 11 Pro, Chrome 158, Desktop mit 1440 × 900 CSS-Pixeln und Pixeldichte 1. Mobil-Emulation in einem frischen Browserkontext mit Touch, 390 × 844 und 844 × 390 CSS-Pixeln und Pixeldichte 2. Beide Kontexte nutzten dieselbe isolierte PHP-Instanz mit MySQL und eigenem Testprofil. Typecheck, Lint und Build erfolgreich. Der Build meldet acht bestehende Warnungen zu Stylesheet-Größen.

Die [Miniwelt](../../../tools/m0/fixtures/README.md) lud über die regulären Content-Routen. Die erste Lernstufe zeigte die Formenfrage. Der Episodenabschluss schrieb drei Sterne in MySQL. Nach Neuladen und nach der Anmeldung im frischen mobilen Browserkontext zeigte die Ortskarte den Abschluss und die freigegebene zweite Kachel. 🟡 Ein reales Mobilgerät stand für diese Station nicht zur Verfügung.

Mit der Drive-Welt lud die Ortskarte Alabastia in beiden Browserkontexten mit sechs Markern und einer freigeschalteten Kachel. „Zuhause“ lud am Desktop mit Bildplatzhalter. Der Medien-Endpunkt antwortete für den fehlenden Hintergrund mit HTTP 404. Die Episode ließ sich abschließen, MySQL enthielt drei Sterne und der frische mobile Browserkontext zeigte den Abschlussmarker.

**Priorität 2.** Der direkte Kartenaufruf nach dem Neuladen und im frischen Browserkontext führte zur Lernstufenauswahl. Der Nutzer musste die Stufe erneut wählen, obwohl die API sie beim Profil speichert. `difficulty-chosen.guard.ts` prüft den flüchtigen Wert aus `GameStateService`. `ProfileService.ensureLoaded()` lädt die Profildaten, stellt daraus aber keine Lernstufe wieder her.

### Offene Kartenchecks aus STATE.md

| Prüfung | Bewertung |
|---|---|
| Galaxie ziehen, Radzoom, Heimat | Am Desktop änderte sich der Canvas beim Ziehen und Radzoom. Der Heimat-Knopf brachte die Heimat wieder ins Bild. Wischen und Pinch änderten den Ausschnitt in der Mobil-Emulation. Langes Wischen mit Schwung und Leistung auf realem Tablet offen. |
| Fragezeichen-Welten und Klickdummy | Vollständiger Sichtabgleich mit den Klickdummys und Antippen unbekannter Welten offen. |
| Galaxie per Tastatur | Fokus auf den Eintrag Miniwelt in der Weltenliste und Enter öffneten die Lernstufenwahl. Vollständige Tab-Reihenfolge über mehrere Welten offen. |
| Etappen- und Ortskarte herauszoomen | Auf der Ortskarte verkleinerte sich der Maßstab von 1 auf 0,714. Anschlag und Umschaltpunkt in Alabastia gesondert beurteilen. |
| Nebel und weicher Weltrand | Nebel- und Randschicht auf der Miniwelt vorhanden. Weichheit bei mehreren Zoomstufen in den echten Karten offen. |
| Marker und Kachel-Freischaltung | Startpunkt wechselte auf den Abschlussmarker. Die zweite Kachel wurde geladen und blieb nach dem Neuladen sichtbar. Darstellung aller vier Zustände auf der Pokémon-Karte offen. |
| Spielstand beim Kartenöffnen | Abschluss, Kachel-Freischaltung und erneutes Laden mit tatsächlicher API und MySQL geprüft. Direktes Fortsetzen verlangt eine erneute Lernstufenwahl. |
| Legende | Ortskarten-Dialog geöffnet und per Escape geschlossen. |
| Minikarte und schmale Ansicht | Minikarte am Desktop und bei 844 CSS-Pixeln Querformat vorhanden (136 px), bei 390 CSS-Pixeln Hochformat ausgeblendet. Verlauf des Ausschnittrechtecks bis zur Gesamtansicht und Touch-Treffflächen offen. |
| Animierter Auto-Fokus und reduzierte Bewegung | In der Mobil-Emulation blieb die Karte bedienbar und ihre Transform-Transition betrug 0 s. Autofokus mit normaler Bewegung und Zusammenspiel mit schnellem Ziehen auf einem realen Touchscreen offen. |
| Pokémon-Gesamtcheck und Vertania-Randbefunde | Referenzen und Dateibestand geprüft. Alabastia an beiden Bildschirmgrößen geöffnet, „Zuhause“ am Desktop abgeschlossen und den Abschlussmarker in der Mobil-Emulation geprüft. Vollständiger Weltdurchlauf, Bildrand bei `map_vertania_wald.webp` und Objekt auf `map_vertania_city.webp` offen. |
| Vorlese-Knopf und Fortsetzen-Dialog | Wiedergabe, Wiederholung und Verständlichkeit der sieben archivierten Hörproben offen. Beide Engine-Ansagen und die fünf Weltaufnahmen stehen separat im [Vertonungsbericht](../../archive/2026-08/2026-08-20_vollbild-karten-mit-pan-zoom/phase-8-vertonung.md). |
| Alte Galaxy-Hub-Felder und Canvas-Farben | Aufräumen als eigener Nachtrag offen. Browserübergreifende Auflösung von `color-mix()` im Canvas offen. |
| Content-Deployment | Freigabe offen. Lokaler Durchlauf und Drive-Inventur verursachten keine Produktivänderungen. |
