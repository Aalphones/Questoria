# Karten-Überarbeitung — Nebel, Orientierung, Bilder

**Angelegt:** 31.08.2026 · **Freigegeben:** 31.08.2026 · **Erweitert:** 13.11.2026 (Phase 7 und 8) · **Status:** archiviert 13.11.2026 — Phase 1–8 umgesetzt, **Plan-Ende-Smoke steht aus (ungeprüft)**

**Erweiterung 13.11.2026:** Sascha hat zwei Klickdummys abgenommen (`entwuerfe/`). Daraus folgen zwei neue Phasen: ein weicher Kartenrand für Etappen- und Ortskarte (Phase 7) und eine **endlose, zur Laufzeit erzeugte Galaxiekarte** als Planetenkarte (Phase 8). Phase 8 löst die Kachelkarte der Planetenkarte ab — dort gelten Phase 1/2/4 nicht mehr.

Alle drei Kartenebenen (Planetenkarte, Etappenkarte, Ortskarte) bekommen die
Struktur aus dem Karten-Konzept vom 31.08.2026, umgesetzt in der bestehenden
Pergament-Farbwelt. Dazu werden die Kartenbilder der Pokémon-Welt und die
Planetenkarte neu erzeugt.

## Woher der Auftrag kommt

Sascha hat ein extern erstelltes Karten-Konzept mitgebracht
(`C:\Users\sasch\Downloads\questoria-map-ui-prototype\questoria-map-prototype`,
HTML/CSS/JS, nicht im Repo). Sein Urteil: Sternen- und Weltenkarten sind
technisch und grafisch schlecht.

**Was daran geprüft zutrifft** (Belege in den Phasen):

- Der Nebel gesperrter Kacheln ist eine Volltonfläche pro 1024er-Kachel —
  ein Schachbrett aus beigen Klötzen, keine Atmosphäre.
- Herauszoomen ist unmöglich: `MIN_ZOOM = 1` bei gleichzeitiger
  Cover-Skalierung heißt, die Karte füllt die Fläche immer randlos und
  schneidet ab. Die ganze Welt ist nie zu sehen.
- Marker kennen nur „geschafft / aktuell / gesperrt". Die Stufe „entdeckt,
  aber noch nicht erkundet" fehlt, damit fehlt die Neugier-Stufe.
- Keine Orientierungshilfe: keine Minikarte, keine Legende auf der Ortskarte.
- Die Kartenbilder selbst sind vor der Überarbeitung des Bild-Ablaufs vom
  26.08.2026 entstanden.

**Was nicht zutrifft:** Die Kartenmechanik in `map-canvas.ts` ist in Ordnung —
Zeigerereignisse, Zwei-Finger-Zoom, Zoom um den Cursor, Klemmung, die
Unterscheidung Tipp/Ziehen. Das Konzept kann davon weniger und empfiehlt in
seiner eigenen README ausdrücklich, die vorhandene Grundlage weiterzuverwenden.
Sie bleibt.

**Was aus dem Konzept nicht übernommen wird** (bewusst, nicht vergessen):

- Die dunkel-kosmische Farbwelt (`#060a15`, Blau/Gold). Questoria ist
  verbindlich Pergament (`docs/design/README.md`). Entschieden am 31.08.2026.
- Die untere Navigationsleiste mit „Missionen / Logbuch / Markt / Profil" —
  diese Bereiche existieren nicht.
- Der Zweier-Umschalter „Galaxy / Planet". Questoria hat drei Kartenebenen als
  echte Routen, keinen Schalter.
- Die Prozent-Koordinaten und die feste 3072er-Weltfläche des Konzepts. Das
  Kachelsystem des Bestands ist stärker.

## Phasen

| # | Phase | Rating | Status |
|---|---|---|---|
| 1 | [Kartenausschnitt und Zoom-Boden](phase-1-kartenausschnitt-und-zoom.md) | heikel | **complete** |
| 2 | [Nebel als eigene Schicht](phase-2-nebel-als-schicht.md) | heikel | **complete** |
| 3 | [Drei Marker-Zustände](phase-3-marker-zustaende.md) | standard | **complete** |
| 4 | [Orientierung: Minikarte und Legende](phase-4-orientierung.md) | standard | **complete** |
| 5 | [Panels und schmale Karten](phase-5-panels-und-schmale-karten.md) | standard | **complete** |
| 6 | [Kartenbilder neu erzeugen](phase-6-kartenbilder.md) | standard | **complete** (Planetenkarten-Bild durch Phase 8 überholt) |
| 7 | [Weicher Kartenrand](phase-7-weicher-kartenrand.md) | standard | **complete** |
| 8 | [Endlose Galaxiekarte](phase-8-endlose-galaxiekarte.md) | heikel | **complete** |

Phase 1 und 2 hängen zusammen (beide fassen die Flächenberechnung an) und
werden in dieser Reihenfolge umgesetzt. Phase 3–5 sind danach unabhängig
voneinander. Phase 6 braucht keine der anderen und kann jederzeit laufen.
Phase 7 setzt Phase 1 und 2 voraus, Phase 8 setzt Phase 4 und 5 voraus; beide sind
untereinander unabhängig und laufen nacheinander (gleiche Dokumente berührt).

## Kontrakt — was die Kartenfläche nach außen anbietet

`qst-map-canvas` ist das gemeinsame Bauteil von drei Screens. Nach diesem Plan
hat es diese Eingänge (neue **fett**):

| Eingang | Typ | Bedeutung |
|---|---|---|
| `tiles` | `readonly MapCanvasTile[]` | alle Kacheln der Karte, freigeschaltet oder nicht |
| `points` | `readonly MapCanvasPoint[]` | Knoten, nur für die Routengeometrie |
| `routes` | `readonly RoutePair[]` | Verbindungen zwischen Knoten |
| `dimmedPointIds` | `readonly string[]` | Knoten, deren Routen neutral gezeichnet werden |
| `unlockedTileIds` | `readonly string[]` | freigeschaltete Kacheln |
| `focusPointId` | `string \| null` | Knoten, auf den einmalig zentriert wird |
| `focusZoom` | `number` | Zoomstufe der Zentrierung |
| **`showMinimap`** | `boolean` (Vorgabe `true`) | Minikarte oben rechts einblenden |

Neuer Ausgang: keiner. Neue exportierte Konstante: `TILE_SIZE` bleibt.

**Gilt nur für Etappen- und Ortskarte.** Die Planetenkarte nutzt ab Phase 8 ein eigenes Bauteil `qst-galaxy-canvas` (`worlds`, `focusWorldId`, `startZoom`; Ausgang `worldChosen`), siehe Phase 8.

Der Nebel ist **keine** Eigenschaft des Screens. Er entsteht in `map-canvas`
allein aus `tiles` und `unlockedTileIds` — die Screens ändern dafür nichts.

## Finale Abnahmekriterien (das Ganze)

1. Auf Etappen- und Ortskarte lässt sich so weit herauszoomen, dass die
   gesamte freigeschaltete Fläche plus Nebelrand vollständig sichtbar ist,
   und so weit hinein, dass eine Kachel ihre native Größe erreicht.
2. Gesperrte Bereiche zeigen keine sichtbaren Kachelkanten mehr. Der Übergang
   von freigeschalteter Fläche zu Nebel ist weich.
3. ~~Knotenpunkte behalten beim Zoomen ihre Bildschirmgröße~~ — **revidiert
   07.09.2026:** Knotenpunkte wachsen/schrumpfen jetzt bewusst mit der Karte
   (wirken sonst wie ein bildschirmfestes Overlay statt Teil der Welt,
   Sascha live getestet). Geblieben ist nur die Untergrenze: das Antippziel
   fällt in keinem Zoomstand unter 44 × 44 px.
4. Jeder Knoten zeigt einen von vier unterscheidbaren Zuständen: unbekannt,
   entdeckt, erkundet, aktuell — jeder mit Form/Symbol, nicht nur Farbe.
5. Auf Etappen- und Ortskarte zeigt oben rechts eine Minikarte die gesamte
   Karte und darin ein Rechteck, das dem tatsächlich sichtbaren Ausschnitt
   entspricht und beim Ziehen mitläuft. (Die Planetenkarte hat stattdessen den
   „Heimat"-Knopf, Phase 8.)
6. Auf schmalen Karten (< 42rem Kartenbreite) verdeckt kein Panel dauerhaft
   die Karte.
7. Die Kartenbilder der Pokémon-Welt sind mit dem Ablauf vom 26.08.2026 neu
   erzeugt und von Sascha abgenommen. (Das Planetenkarten-Bild ist durch
   Phase 8 überholt.)
8. `npm run lint` und `npm run build` im Frontend laufen sauber durch.
9. **(Phase 7)** Am echten Weltrand läuft Karte und Nebel in einem weichen
   Verlauf in die Void-Farbe aus, keine gerade Kante.
10. **(Phase 8)** Die Planetenkarte ist in jede Richtung endlos ziehbar; hinter
    jeder Welt tauchen neue auf, dieselbe Stelle sieht beim Zurückkehren gleich
    aus. Installierte Welten sind antippbar, entdeckte blass und verschlossen,
    unbekannte Fragezeichen ohne Reaktion.

## Smoke-Checkliste (Sascha, am Bildschirm)

Reihenfolge bewusst: oben stehen die Stellen, an denen ich unsicher bin.

1. 🟡 **Herauszoomen bis zum Anschlag** auf der Ortskarte Alabastia. Erwartung:
   beide Kacheln plus Nebelrand vollständig im Bild, mittig, keine
   Sprünge beim letzten Rasterschritt. *(Unsicher: die Klemmung muss von
   „Welt füllt Fläche" auf „Welt passt in Fläche" umschalten — genau am
   Umschaltpunkt sitzt der wahrscheinlichste Fehler.)*
2. 🟡 **Nebelkante ansehen** — irgendein gesperrter Bereich. Erwartung: weicher
   Verlauf, keine geraden Kanten im 1024er-Raster. *(Unsicher: die Weichheit
   der Maske ist ein fester Pixelwert, der bei starkem Zoom mitskaliert und
   dann zu weich oder zu hart aussehen kann.)*
3. ✅ **Beim Zoomen auf einen Ort achten** (revidiert 07.09.2026 — siehe AK 3).
   Erwartung jetzt: das Ortssymbol wächst/schrumpft mit der Karte, bleibt
   aber nie unter 44 px. Am Bildschirm bestätigt, dass die alte
   Gegenskalierung (konstante Bildschirmgröße) sich falsch anfühlte —
   deshalb entfernt, nicht weiter unsicher.
4. Zwei Finger auf dem Tablet: Zoomen und Schieben gleichzeitig, dann loslassen
   und einen Ort antippen. Der Ort muss öffnen, nicht die Karte springen.
5. Minikarte: ziehen und zoomen, das Rechteck darin muss passen. Bei voller
   Übersicht füllt es die Minikarte ganz.
6. Einen bisher gesperrten Ort freispielen. Erwartung: der Nebel weicht dort
   zurück, die Nachbarkachel wird sichtbar.
7. Fenster auf Handybreite ziehen: Panel klappt zu, Karte bleibt bedienbar.
8. Systemeinstellung „Bewegung reduzieren" an: keine Animationen mehr, aber
   alles weiterhin bedienbar.
9. Kartenbilder: die fünf Bilder der Etappen- und Ortskarten ansehen. Prüfstein
   steht in `MAPS.md` → „Abnahme".
10. 🟡 **Weltrand (Phase 7):** auf der Ortskarte ganz herauszoomen, Rand
    ansehen. Erwartung: weicher Verlauf in die Void-Farbe, bei starkem
    Hineinzoomen am Rand mitwachsend.
11. 🟡 **Galaxie auf dem Tablet (Phase 8):** schnell in eine Richtung wischen,
    weit weg ziehen, Heimat-Knopf, herauszoomen für viele Welten. Erwartung:
    flüssig, mit Schwung, keine Lücken. *(Unsicher: Zeichenaufwand der
    Nebelflecken auf dem Tablet.)*
12. Galaxie per Tastatur: Tab durch die installierten Welten, Enter öffnet.

## Summary

Etappen- und Ortskarte haben jetzt einen weichen Nebel als eigene Schicht, Herauszoomen bis zur Gesamtansicht, vier Marker-Zustände, Minikarte, Legende, ein gemeinsames Kartenpanel und einen weichen Weltrand. Die sechs Kartenbilder der Pokémon-Welt sind neu erzeugt und abgenommen. Die Planetenkarte ist keine Kachelkarte mehr, sondern eine endlose, zur Laufzeit gezeichnete Galaxiekarte (neues Bauteil `ui/galaxy-canvas`, ADR-025) mit Heimat-Knopf statt Minikarte. Am Bildschirm abgenommen ist davon nur Phase 6 (Bilder) und das geänderte Zoom-Verhalten der Kartenpunkte; Phase 7 und 8 sowie der Plan-Ende-Smoke sind **nicht** am Bildschirm geprüft.

## Files touched

- `frontend/src/app/ui/map-canvas/` (Fläche, Nebel, Randschicht, Minikarte, Legende, `map-point/`), `frontend/src/app/ui/map-panel/` (neu), `frontend/src/app/ui/galaxy-canvas/` (neu, Phase 8)
- `frontend/src/app/features/main-hub/`, `features/map/`, `features/timeline/` (Screens auf die neuen Bauteile)
- `frontend/src/styles/_tokens.scss`, `_motion.scss`, `_breakpoints.scss`
- `data/hub/`, `data/themes/pokemon/maps/`, `data/themes/pokemon/cover.webp` (außerhalb von Git, Drive), `data/_authoring/image-prompts/MAPS.md`, `data/_authoring/image-tools/remacri_upscale.py`
- `docs/decisions/022`–`025`, `docs/code-map.md`, `docs/design/README.md`, `docs/glossary.md`

## Commits

Phase 1–2: `3c90ca3`, `8478597` · Phase 3: `8e33dd9` · Phase 4: `76dc726` · Phase 5: `41efeb6` · Phase 6: `c63ce9b`, `1305b57` · Nachtrag Zoom-Verhalten: `5ab5dce`, `69cf1bc` · Erweiterung: `a3377ab` · Phase 7: `9fa426f` · Phase 8: `371096a`

## Deviations from plan

- Phase 3 (Knotengröße gegen den Zoom festhalten) wurde nach dem Live-Test am 07.09.2026 **revidiert**: Knoten wachsen mit der Karte, nur die 44-px-Untergrenze blieb (AK 3).
- Phase 6: die erste Planetenkarte (Nebel-Heldenaufnahme) wurde neu gebaut; ungeplant kam ein neuer Weltknoten-Cover dazu. Das Planetenkarten-Bild ist durch Phase 8 überholt und wird nicht mehr geladen.
- Plan am 13.11.2026 um Phase 7 und 8 erweitert (zwei abgenommene Klickdummys). Phase 8 löst für die Planetenkarte Phase 1/2/4 ab.
- Phase 8 im Einzelnen: Report-Back in `phase-8-endlose-galaxiekarte.md`.

## Follow-ups

- **Plan-Ende-Smoke** laut Checkliste oben ist nicht gelaufen — Phase 7 (Weltrand), Phase 8 (Galaxie am Tablet, Tastatur, Sichtabgleich gegen den Klickdummy) sind ungeprüft.
- 🟡 Offene Randbefunde bei Vertania: abgedunkelter Rand bei `map_vertania_wald.webp`, unklares graues Objekt unten bei `map_vertania_city.webp`.
- **Aufräumen nach Phase 8:** `hub_map` und `installed_themes[].tile_id/x/y/size` aus Schema, JSON, `content.types.ts`, `content.service.ts`, `JSON_SCHEMA_REFERENCE.md`, `glossary.md`, `HANDOFF.md`; dazu `features/main-hub/theme-card/` (von nichts mehr benutzt) und `ContentService.hubAssetUrl`.
