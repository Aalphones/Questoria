# Phase 7 — Weicher Kartenrand

**Status:** umgesetzt (13.11.2026)

**Rating:** standard — eine zusätzliche Zeichenschicht in der Kartenfläche, keine neue Rechnung.

**Setzt voraus:** Phase 1 und 2 (Bezugsflächen und Nebelschicht stehen). Gilt für Etappen- und Ortskarte; die Planetenkarte hat keinen Rand (Phase 8).

## Kontext — was gelesen werden muss

| Datei | Warum |
|---|---|
| `entwuerfe/ortskarte-klickdummy.html` (in diesem Plan-Ordner) | **verbindliches Aussehen.** Im Skript: Ebene `#edge`, Maske `maskEdge`, Weichzeichner `blurEdge` |
| `frontend/src/app/ui/map-canvas/map-canvas.html` | Reihenfolge der Schichten, Nebel-`<svg>` aus Phase 2 |
| `frontend/src/app/ui/map-canvas/map-canvas.ts` | `tiles`, Bounding-Box aller Kacheln, Konstanten `FOG_BLUR_*` |
| `frontend/src/app/ui/map-canvas/map-canvas.scss` | `.map-canvas__fog` als Vorbild |
| `docs/decisions/023-nebel-als-eigene-schicht.md` | wo die Void-Farbe herkommt |

## Der Befund

Seit Phase 1 gibt es eine Fläche außerhalb der Karte, wenn man ganz herauszoomt, gefüllt in `--color-map-void` (Phase 2, E5). Der Nebel ist weich, aber dort, wo die **Welt selbst** aufhört (kein Nachbar-Kachel mehr vorhanden), bricht Gelände und Nebel mit einer geraden Kante gegen den Void ab. Das ist die einzige harte Kante auf der ganzen Karte. Sascha hat am 13.11.2026 entschieden: der Rand läuft weich in den Void aus.

Verworfen: den Nebel über den Weltrand hinaus weiterzeichnen — er verspricht Land, wo keins ist, und macht das Ende der Karte unsichtbar.

## Entscheidungen

**E1 — Eine weitere SVG-Schicht `.map-canvas__edge`, über dem Nebel, unter den Knoten.** Reihenfolge im `__world`: Kacheln → Routen → Nebel → **Rand** → `qst-map-point`.

**E2 — Der Rand ist eine Void-Fläche mit einem weichgezeichneten Loch.** Ein Rechteck in `--color-map-void` deckt die Welt plus großzügig Umgebung, mit einer Maske: weiß überall, darin ein schwarzes Rechteck = **Bounding-Box aller Kacheln, um `EDGE_INSET` nach innen eingerückt**, mit `feGaussianBlur`. Ergebnis: am echten Weltrand ist die Karte fast ganz in Void getaucht (ca. 96 %), `EDGE_INSET` Weltpixel weiter innen fast ganz klar.

**E3 — Werte als benannte Konstanten in `map-canvas.ts`:** `EDGE_INSET = 90`, `EDGE_BLUR = 55` (Weltpixel, wie bei den Nebelwerten skalieren sie mit der Karte). Aus dem Entwurf übernommen, dort am Bildschirm gesehen und freigegeben.

**E4 — Nur am echten Weltrand.** Die Maske richtet sich nach der Bounding-Box **aller** Kacheln (nicht der freigeschalteten, nicht der sichtbaren Fläche). An der Grenze zwischen freigeschalteter Fläche und Nebel entsteht kein zusätzlicher Rand — das macht der Nebel.

**E5 — Keine Bildanfragen, keine Zeigerereignisse.** `aria-hidden="true"`, `pointer-events: none`. Der Rand ist reine Optik.

## Abnahmekriterien

1. Ganz herausgezoomt läuft Karte und Nebel am Weltrand in einem sichtbaren Verlauf in die Void-Farbe aus, keine gerade Kante.
2. Hineingezoomt am Weltrand sieht man denselben Verlauf, er wächst mit der Karte mit.
3. Zwischen freigeschalteter Fläche und Nebel entsteht **kein** zusätzlicher Verlauf.
4. Auf einer Karte ohne Rand im Blickfeld (mitten in der Welt) ist die Schicht unsichtbar.
5. Knoten am Rand bleiben voll lesbar (die Schicht liegt darunter) und antippbar.
6. Pro Kachel geht weiterhin keine zusätzliche Bildanfrage raus.

## Checkliste

- [x] `map-canvas.ts`: Konstanten `EDGE_INSET`, `EDGE_BLUR`; `computed` `edgeHole` — Rechteck der Bounding-Box aller `tiles()`, um `EDGE_INSET` eingerückt.
- [x] `map-canvas.html`: `<svg class="map-canvas__edge">` zwischen Nebel-`<svg>` und `<ng-content select="qst-map-point" />`. Filter und Maske mit festen IDs (`qst-edge-blur`, `qst-edge-mask`, Muster wie Phase 2), `filterUnits="userSpaceOnUse"` mit großzügigem Bereich (Faustwert aus dem Entwurf: Welt ± 1200 px).
- [x] `map-canvas.scss`: `.map-canvas__edge` wie `.map-canvas__fog` positionieren; Füllung `fill: var(--color-map-void)`.
- [ ] Am Bildschirm gegen den Entwurf vergleichen (herauszoomen, Rand ansehen).
- [x] `docs/decisions/023-nebel-als-eigene-schicht.md`: Abschnitt „Weltrand" nachtragen (kein neues ADR).
- [x] `docs/code-map.md`, Zeile „Kartenfläche": Randschicht nachtragen.
- [x] `npm run lint`, `npm run build` im Frontend.

## Report-Back

Vorgänger-Stand aus abgebrochener Session übernommen (Konstanten, `edgeHole`, `edgeArea`, SVG-Schicht, SCSS) — deckt sich mit Entwurf (`#edge`, `maskEdge`, `blurEdge`), nur `EDGE_REACH = 1200` als benannte Konstante. Geändert: `map-canvas.ts/.html/.scss`, ADR-023 (Abschnitt „Weltrand"), `code-map.md`. Lint grün, Build grün. Kein Test (private). 🟡 Optisches Abgleichen am Bildschirm (Checkliste-Punkt „Am Bildschirm vergleichen") nicht live gelaufen — Plan-Ende-Smoke Punkt 10. 🟡 `map-canvas.scss` liegt jetzt 382 Byte über dem 4-kB-Budget (Warnung, kein Fehler).
