# Design — Questoria

> **Abgelöst am 24.12.2026.** Aufbau, Farben und Bedienung gibt jetzt der [Entwurf des Spielausbaus](../archive/2026-12/2026-12-24_spielausbau/artifacts/README.md) vor, die Entscheidung steht in [ADR-049](../decisions/049-rahmen-und-weltkleid.md). Diese Vorlage beschreibt nur noch Bildschirme, die noch nicht umgezogen sind. Verbindlich bleiben die Maße des Druckbogens (63 × 88 mm, A4, 3×3, mittig).

**Galaxie, Kapitelauswahl und Kapitelpfad** sind verbindlich in [ebenen.md](ebenen.md) beschrieben ([ADR-057](../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)). Was diese Datei zu Planeten-, Etappen- und Ortskarte sagt, ist damit abgelöst.

Visuelle und interaktive Vorlage für die gesamte Spieloberfläche. Erstellt am
31.07.2026 mit Claude Design, wortgetreu übernommen in
[HANDOFF.md](HANDOFF.md), lauffähiger Prototyp unter [prototype/](prototype/).

## Was hier verbindlich ist — und was nicht

| Teil | Status |
|---|---|
| Farben, Typografie, Abstände, Radien, Schatten — Quelle: [prototype/ds/styles.css](prototype/ds/styles.css), Überblick in HANDOFF.md → „Design Tokens" | **Verbindlich.** Diese Datei ist die einzige Wahrheit für Token-Werte; das Frontend übernimmt sie 1:1 als CSS-Custom-Properties. Pixelnah umsetzen, aber als Angular-Komponenten — nicht das Prototyp-HTML kopieren. |
| Screen-Aufbau, Zustände, Copy, Animationen (HANDOFF.md) | **Verbindlich** als Zielbild. |
| Druckbogen-Geometrie (mm-Raster) | **Verbindlich im Maß** (63 × 88 mm, A4, 3×3, mittig) — **nicht in der Technik.** Die `@page`-/Browserdruck-Lösung des Prototyps ist überholt, siehe Abweichung 10. Wer hier px statt mm rechnet, druckt Karten, die nicht in die Hüllen passen. |
| `prototype/index.html`, `support.js`, `image-slot.js` | **Nur Referenz.** Eigene Template-Runtime des Prototyps — wird nicht nachgebaut, existiert nur, damit der Prototyp lokal läuft. |
| `prototype/data/world_piraten.json` | **Nur Referenz.** Beispiel-Content in einer eigenen, flachen Struktur — nicht das Content-Schema. Verbindlich ist [JSON_SCHEMA_REFERENCE.md](../../data/_authoring/JSON_SCHEMA_REFERENCE.md). |
| Alle Bildflächen | Platzhalter mit erwartetem Dateinamen. Reale Assets nach [ASSET_REQUIREMENTS.md](../../data/_authoring/ASSET_REQUIREMENTS.md). |

## Screens → Frontend-Features

Der Prototyp führt zehn Screens als eine Zustandsmaschine. Im Angular-Frontend
werden daraus Routen/Features (siehe [code-map.md](../code-map.md)):

| Screen im Prototyp | Feature | Inhalt |
|---|---|---|
| *(kein Prototyp-Screen)* | `features/auth/` | Anmeldung mit Name oder E-Mail und Passwort, siehe Abweichung 9 |
| *(kein Prototyp-Screen)* | `features/profile/` | „Mein Profil“ mit Bild, Name, Anmeldung und verbundenen Apps |
| `hub` | `features/main-hub/` | Planetenkarte mit den installierten Themenwelten |
| `level` | `features/main-hub/level-select/` | Lernstufen-Auswahl (Matrose/Navigator/Kapitän) — eigener Screen unter derselben Feature-Wurzel |
| `timeline` | `features/timeline/` | Etappenkarte der Story-Arcs, Sterne pro Etappe |
| `map` | `features/map/` | Ortskarte eines Arcs, Nodes + Routen + Kompassrose |
| `dialog` | `features/events/dialog/` | Visual-Novel-Layout, zwei Bühnenplätze `left`/`right` — ein Eventtyp wie jeder andere |
| `minigame` | `features/events/multiple-choice/` | Multiple Choice im Prototyp, weitere Eventtypen folgen |
| `result` | `features/result/` | Sterne, Statistiken, Erfolg, Banner für die neue Sammelkarte |
| `cards` | `features/cards/` | Trophäenhalle: Gruppen, Filter, Kartendetail, Druckauswahl |
| `print` | `features/cards/print/` | A4-Druckbogen, 3×3-Raster, Schnittmarken |
| *(kein Prototyp-Screen)* | `features/city/` | „Stadt“, Vorlage [stadt.html](../archive/2026-12/2026-12-28_gemeinsame-stadt/artifacts/stadt.html): Karte im Vollbild; oben links Galaxie und Bewohner mit Freude, in der Mitte die Rohstoffe; unten links „Ansicht“, unten rechts „Bauen“. Baumenü hochkant unten, quer links. Platzieren mit Schatten, Pfeilrahmen und „Bauen/Abbrechen“. Gebäude ohne Weg rot markiert |

Die globale Kopfleiste (HUD) des Prototyps gibt es in der App nicht mehr; jeder Screen setzt seinen Rahmen aus `ui/game-menu/`, `ui/round-button/` und `ui/stock-bar/` zusammen ([ADR-049](../decisions/049-rahmen-und-weltkleid.md)).

## Bewusste Abweichungen vom Prototyp

Der Prototyp ist Design-Vorlage, keine Architekturvorlage. Diese Stellen
weichen in der Umsetzung ab — jeweils mit Grund:

- ✅ **Die Planetenkarte ist eine endlose Galaxiekarte.** Der Prototyp zeigte eine
  Kachelkarte mit festen Weltknoten. Produktiv ist es ein Canvas, dessen Sterne und Nebel zur Laufzeit aus Zufallszahlen entstehen; Planeten gibt es nur für installierte Welten ([ADR-025](../decisions/025-endlose-galaxiekarte.md), Nachtrag 25.12.2026). Statt der Minikarte gibt es einen Heimat-Knopf.

0. ✅ **Der Prototyp kannte noch keine Eventliste.** Er hat feste Screens
   `dialog` und `minigame` und eine fest verdrahtete Abfolge dazwischen.
   Produktiv ist eine Episode eine Eventliste, die die Event Engine abspielt
   ([ADR-004](../decisions/004-event-engine.md)) — das Aussehen der beiden
   Screens bleibt gültig, ihre Rolle als Sonderweg nicht. Auch die Vokabeln im
   Prototyp-Code (`minigame`, `game_type`) sind alter Stand und werden nicht
   nachgezogen; verbindlich ist [glossary.md](../glossary.md). **Gebaut:** fünf
   Eventtypen laufen über denselben Ablaufmechanismus, die Testwelt
   `dev_fixture` spielt alle fünf in einer Episode durch.
1. **Content bleibt gesplittet.** Der Prototyp packt Welt, Etappen, Orte und
   Karten in eine Datei. Das Projekt bleibt bei `main_hub.json` /
   `world_config.json` / Episoden / Event-Konfigurationen / `cards.json`.
   Kartenformat und Kartenliste stehen in `cards.json` der jeweiligen Welt
   (verbindlich: [JSON_SCHEMA_REFERENCE.md](../../data/_authoring/JSON_SCHEMA_REFERENCE.md)
   Abschnitt 3), die Node-Geometrie bei der jeweiligen Map. *(Bis 18.08.2026
   stand hier fälschlich, die Karten hingen an `world_config.json` — das war
   nie so; ausgeliefert werden sie über den Welt-Aufruf, siehe ADR-011.)*
2. **Node-Positionen liegen bei der Map, nicht bei der Episode.** Die Karte
   kennt ihre Punkte (Prozent-Koordinaten relativ zum Kartenbild), die Episode
   verweist nur über `node_id` darauf. Geometrie zum Bild, Inhalt zur Episode.
3. **Antwortbilder werden benannt, nicht geraten.** Der Prototyp leitet den
   Dateinamen eines Bildantwort-Slots aus dem Antworttext ab. Produktiv steht
   der Dateiname im Content — sonst bricht jede Textkorrektur ein Bild.
4. **Kartenvergabe ist ein eigenes Event.** Im Prototyp ist die gewonnene Karte
   fest verdrahtet; produktiv steht am Ende der Eventliste ein `reward`-Event
   mit der Karten-ID in seiner Konfiguration.
5. **„Weiter" statt „Minispiel starten".** Der Prototyp beschriftet den
   Übergang vom Dialog zur Aufgabe mit dem Namen der Spielart. Produktiv
   heißt der Knopf schlicht „Weiter" — die Aufgabe folgt ohnehin als
   nächstes Event, ein Eventname im Knopf würde eine Kategorie betonen, die
   für das Kind keine Rolle spielt.
6. **Weiterraten statt Sperre.** Der Prototyp sperrt eine Aufgabe nach dem
   ersten falschen Klick endgültig. Produktiv bleibt sie offen — falsche
   Antworten werden ausgegraut, das Kind darf weiterprobieren, bis die
   richtige gefunden ist. Für die Sterne zählt trotzdem nur der erste
   Versuch (Entschieden-vor-dem-Bauen, Punkt 1 im Plan).
7. ✅ **Die dritte Statistik-Karte heißt anders als im Prototyp.** Der
   Prototyp zeigt „Neue Wörter gelernt" — diese Zahl gibt es in keiner Spalte
   und hätte erfunden werden müssen. **Gebaut** (Plan Phase 8): die dritte
   Kachel zeigt „Aufgaben geschafft", die über alle Läufe gewachsene Zahl
   dieser Welt aus der Statistik-Tabelle.
8. **Kein Mockup für `text_input` und `image_search`.** Der Prototyp bildet
   nur `dialog` und `minigame` (Multiple Choice) visuell ab. Beide neuen
   Aufgaben-Typen übernehmen die gemeinsame Aufgaben-Hülle (`ui/task-card/`)
   und folgen deren Bildsprache, ohne eigene Prototyp-Vorlage. **Phase 5**
   ergänzt für die Bildsuche einen eigenen `fill`-Modus der Hülle: Ihr Körper
   füllt statt sich am Inhalt zu bemessen die volle Resthöhe der Bühne, das
   Suchbild wächst darin bis zum Rand bei festem 16:9 (Content-Kontrakt für
   die Ziel-Koordinaten), Zähler und Rückmeldung bleiben ohne Rollen sichtbar.
   `fill` ist ein Opt-in-Eingang an `ui/task-card/` — die anderen drei
   Aufgaben-Typen setzen ihn nicht und bleiben unverändert.
9. **Anmeldung und eigenes Profil.** Der Prototyp-Screen `login` zeigt die frühere Profilauswahl. In der App führt die Anmeldung direkt in die Galaxie. Die Galaxie hat eine Kopfleiste, damit „Mein Profil“ und „Abmelden“ auch bei leerem Katalog erreichbar sind. Aufbau und Verhalten stehen in [Phase 2 der Nutzerverwaltung](../archive/2026-12/2026-12-22_nutzerverwaltung/phase-2-profil.md).

10. **Der Druckbogen wird ein PDF, kein Browserdruck.** Der Prototyp blendet
    per `@media print` alles außer dem Bogen aus und ruft `window.print()`.
    Damit hängt der Maßstab am Druckdialog: eine aktive Seitenanpassung
    („an Seite anpassen") schrumpft die Karte unbemerkt, und genau das darf
    nicht passieren. Produktiv entsteht stattdessen eine A4-PDF-Datei mit
    Millimeter-Koordinaten; die Bildschirmansicht bleibt eine reine Vorschau
    mit Prozent-Positionen. Das Verfahren ist erprobt — gedruckt, geschnitten,
    nachgemessen — und liegt vollständig in
    [docs/knowledge/druckbogen-geometrie.md](../knowledge/druckbogen-geometrie.md)
    (ADR-013, nicht abgelegt). Die Schnittmarken
    liegen deshalb auch nicht als gestrichelter Rahmen auf den Zellen, sondern
    als kurze Striche in den Blatträndern — über eine Karte läuft nie ein Strich.
11. **Die Kopfleiste bleibt beim Screen, statt in die App-Hülle zu ziehen.** Im
    Design steht sie „sticky oben" auf allen Spiel-Screens.
    Produktiv steht sie still, weil sie die obere Zeile eines Screen-Grids ist —
    kein `sticky` mehr nötig. Eingebunden wird sie weiterhin von jedem Screen
    selbst: sie nimmt Rückweg, Welttitel, Lernstufe und Fortschritt als Eingaben
    entgegen, und jeder Screen kennt seinen eigenen Rückweg. Der Umzug in die
    Hülle würde all das aus der Route rekonstruieren — machbar, aber nicht in
    derselben Änderung, die jeden Screen gleichzeitig betrifft
    ([ADR-017](../decisions/017-vollbild-doktrin.md)).

12. **Die Planetenkarte passt sich ein und füllt den Rand mit einer
    weichgezeichneten Kopie ihrer selbst.** *(Ersetzt die frühere Fassung
    „rollt waagerecht" — verworfen bei der Abnahme am 19.08.2026, weil Welten
    aus dem Bild liefen.)* Die Karte wird wie Etappen- und Ortskarte
    größtmöglich in die Bühne eingepasst und mittig gestellt, mit einem
    Luftring, in den Knoten am Kartenrand mit ihrem Namensschild ragen dürfen.
    Der dabei frei bleibende Bildschirmrand trägt dieselbe Karte ein zweites
    Mal: formatfüllend, weichgezeichnet, abgedunkelt. Bewusst eine zweite Ebene
    statt die Karte selbst formatfüllend zu beschneiden — die Weltkoordinaten
    im Content sind Prozentwerte des unbeschnittenen 16:9, ein Zuschnitt würde
    jeden Knoten von seiner Landmarke wegschieben. Waagerechtes Rollen gibt es
    damit nicht mehr; alle Welten sind immer gleichzeitig im Bild.

13. **Etappen- und Ortskarte passen sich ein, statt den Rahmen randlos zu
    füllen.** Der Prototyp zeigt die Kartenfläche randlos. Produktiv behält
    sie 16:9 und wird auf jedem Fensterformat so groß wie möglich eingepasst
    (`min(100cqw, 100cqh·16/9)`), die Rahmenfläche bekommt eine Token-Farbe
    (`--color-map-frame-bg`) statt Grau. Grund: die Knotenkoordinaten sind
    Prozentwerte des Kartenbildes — Beschneiden könnte einen Ort unerreichbar
    machen, was für ein Erstklässler-Spiel nicht verhandelbar ist (Phase 3).

14. **Die Lernstufen-Karten tragen ein Bild, das im Design nicht vorkommt.**
    Abschnitt 3 des HANDOFF zeigt drei reine Farbkarten mit Punkten und einem
    Beschreibungssatz. Produktiv steht darüber eine optionale Bildfläche: Nennt
    eine Stufe in `world_config.json` ein `image`, zeigt die Karte es; nennt sie
    keins, bleibt exakt die Karte aus dem Design übrig. Grund ist die erste
    Spielrunde — der Screen war der leerste des Spiels. Die Schwierigkeit hängt
    weiterhin an den Punkten und am Text, nie am Bild und nie allein an der
    Farbe ([ADR-018](../decisions/018-lernstufen-bilder-im-content.md)).
    Nebenbefund derselben Phase: die Farbkarten aus dem Design existierten
    bis dahin gar nicht — gebaut waren Textpillen. Sie sind jetzt nachgezogen.

15. **Die Kartenpanels sind seit dem 31.08.2026 ein gemeinsames Bauteil.** Der
    Prototyp zeigt drei verschiedene Info-Panels (eins je Kartenebene, eins
    fehlte ganz auf der Ortskarte). Produktiv teilen sich alle drei
    `ui/map-panel/` — Tag, Titel, Hinweis, optional Zwischenstand mit Balken.
    Auf schmalen Karten (< 42rem Kartenbreite) sitzt es als Leiste am unteren
    statt am oberen Rand und klappt nach oben auf, statt den oberen Kartenrand
    zu verdecken (Karten-Überarbeitung, Phase 5).

## Offene Punkte

- ✅ **Node-Größen sind im Prototyp px-Werte** (`size: 200`, `width: 132`),
  während die Positionen in Prozent stehen. Auf kleinen Viewports rücken die
  Knoten dadurch zusammen und überlappen. **Gelöst:** `qst-map-point` gibt die
  Größe als Container-Einheit (`cqw`, Anteil der Kartenbreite) an seine Kinder
  weiter — die Knoten schrumpfen mit der Karte statt zu überlappen.
- ✅ **Der Prototyp verzerrt die Routen-Kurven** (`preserveAspectRatio="none"`).
  **Gelöst:** `qst-map-canvas` hat ein festes Seitenverhältnis 16:9, deshalb
  braucht die Routenebene keine Verzerrung mehr (Standard-`preserveAspectRatio`)
  und Kurven treffen die Knoten auf jeder Fensterbreite.

## Prototyp starten

```bash
npx serve docs/design/prototype
```

Dann `index.html` öffnen. Direkt per `file://` schlägt das Laden des
Beispiel-Contents fehl; der Prototyp fällt dann auf eine eingebettete Kopie
zurück und sieht identisch aus.

## Nicht Teil dieses Designs

Das ursprünglich mitgelieferte Konzept eines Sammelkarten-**Generators**
(Template-Editor, Layer, Auto-Shrink, PDF-Export) gehört zu einem anderen
Projekt und wurde bewusst nicht ins Repo übernommen. Questoria erzeugt keine
Karten — es zeigt fertige Kartenbilder, schaltet sie frei und druckt sie.
