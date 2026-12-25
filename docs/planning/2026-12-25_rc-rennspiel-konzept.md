> Von Sascha am 25.12.2026 eingereicht, Wortlaut unverändert. Eingeplant als [Masterplan § 9, M7](QUESTORIA_2_MASTERPLAN.md). Noch kein Umsetzungsplan.
>
> Für die Planung gelten die Regeln des Projekts, wo das Konzept davon abweicht:
> - Ein Rennen ist ein Eventtyp mit Angular-Komponente wie jeder andere ([ADR-004](../decisions/004-event-engine.md)); ein eigener Minigame Host entsteht nicht.
> - Das Backend interpretiert kein Gameplay. Serverseitige Nachsimulation, Ergebnisprüfung und öffentliche Ranglisten (§ 12.2) bräuchten vorher eine eigene Entscheidung.
> - Online-Mehrspieler (P3) ist durch die [Nicht-Ziele](../PROJECT.md#nicht-ziele) ausgeschlossen.
> - Automatisierte Unit- und Property-Tests (§ 13.1) gibt es in diesem Projekt nicht; Belege kommen aus Proben wie beim Spielausbau.
> - Offen für die Planung: eigene Rennmarken oder die Wirtschaft der Welt (§ 11).

# Questoria – Miniatur-Rennsport mit RC-Autos

**Game Design & technisches Umsetzungskonzept**  
Stand: 25. Dezember 2026  
Arbeitstitel: **Micro Rally – Diorama Racing**  
Ziel: Ein eigenständiges, in Questoria wiederverwendbares Echtzeit-Minispiel, inspiriert von dem Spielgefühl des historischen 3-D Ultra Radio Control Racers (1999). Nicht dessen vollständiger Nachbau.

## 1. Produktentscheidung

Der besondere Reiz ist nicht einfach ein Rennen mit kleinen Autos. Er entsteht aus dem Zusammenspiel von **Miniaturwelten, einer erhöhten Kamera, die dem Auto folgt, gut spürbarer Trägheit, Sprüngen, timingabhängigen Streckenhindernissen und überschaubaren Meisterschaften**. Der Spieler lernt nicht nur eine Ideallinie, sondern auch, wie eine scheinbar riesige Alltagsumgebung funktioniert.

**Technisch bewusst 2D/2,5D, nicht echtes Laufzeit-3D:** Vorgefertigte Bildschichten, Sprites, eine feste diagonale Top-down-Projektion, 2D-Kollisionsgeometrie und ein schlankes Höhenmodell bilden die gesamte Strecke. Die Kamera verschiebt den sichtbaren Ausschnitt über das Diorama. Streckenverlauf und Objekte werden aus unabhängig vom Bild definierten Daten berechnet. Blender kann optional Bilder offline erzeugen; das Spiel benötigt weder Meshes noch dynamische 3D-Beleuchtung auf dem Endgerät.

**Eingabe von Anfang an:** Android/iOS-Touch (Landscape), Tastatur und Controller sind gleichwertige Eingabegeräte. Alle verwenden dasselbe Input- und Physikmodell. Einstellungen für Steuerung, Tastenbelegung und Assistenz sind Teil des MVP, nicht nachträgliche Portierungsaufgaben.

### Design-Säulen

1. **Spielzeugmaßstab:** ein Getränkekarton, Blumentopf oder Holzbrett ist eine Landmarke, nicht nur Dekoration.
2. **Klar lesbarer Ausschnitt:** Spielerfahrzeug bleibt sichtbar; feste Kamerarichtung, weiches Mitscrollen, mehr Sicht in Fahrtrichtung. Keine automatisch mitdrehende Kamera.
3. **Arcade zuerst:** in 30 Sekunden intuitiv, nach vielen Runden noch optimierbar. Fahrfehler kosten Zeit, nicht den gesamten Lauf.
4. **Eine Strecke, mehrere Herausforderungen:** Zeiten, Positionsrennen, saubere Fahrten, Abkürzungen, Sammelaufgaben, Meisterschaften.
5. **Content statt Engine-Fork:** Eine Racing-Runtime mit datengetriebenen Strecken, Fahrzeugen und Regeln. Neue Welten benötigen Content und nicht jeweils individuelle Physik.
6. **Eigenständige Gestaltung:** eigenes Layout, eigene Kulissen, Namen, Texte, Sounds, Fahrzeuge und Regeln. Keine historischen Screenshots als Spielhintergrund, keine übernommenen Markenlogos, Dateien oder Melodien.

## 2. Mechanikanalyse des Vorbilds

Die Quellenlage umfasst zeitgenössische Produktinformationen, archivierte Spielbeschreibungen und detaillierte Spielberichte; das Original wurde hier nicht selbst ausgeführt. Die vom Herausgeber beschriebene Kamera und sein Screenshot sind wichtige Designvorgaben. Zahlenwerte des nachfolgenden Konzepts sind eigene Startparameter, **keine rekonstruierten Werte des Originalcodes**.

| Historische Mechanik (belegt) | Warum sie funktioniert | Übertragung in Questoria |
|---|---|---|
| Diagonale Sicht von oben auf RC-Fahrzeuge und eine belebte Umgebung. | Maßstab, Situationen und Hindernisse sind intuitiv lesbar. | Feste axonometrische Projektion, verschiebbare Kamera, aufgelöste Bildschichten. |
| Vier Fahrzeuge mit unterschiedlichen Eigenschaften: wendig/schnell, stabil/schwer, ausgewogene und auf Geradeausfahrt ausgelegte Varianten. | Eine andere Fahrzeugwahl ändert, wie man dieselbe Strecke fährt. | Vier eigene Archetypen, erkennbare Stärken und Nachteile; transparente Werte. |
| Geringes Gewicht bedeutet auf unebenem Untergrund und beim Kontakt mit anderen Autos ein höheres Risiko. | Geschwindigkeit allein gewinnt nicht; Fahrkontrolle und Landungen zählen. | Seitengriff, Masse, Sprungimpulse, Kipp-/Erholungszustand. |
| Unterschiedliche Kurven, Sprünge, Unebenheiten und diegetische Hindernisse; einige Strecken verzichten auf künstliche Fallen. | Fahrtechnik und Beobachtung wechseln sich ab. | Datengetriebene Kurven/Untergründe/Rampen, vorhersehbare Hinderniszyklen. |
| Streckenseitig platziertes, aufnehmbares und zeitlich begrenzt wirksames Zubehör; abschaltbar. | Positions- und Timingentscheidungen, statt nur Gas zu geben. | Kleine Auswahl eigener Power-ups; reine Skill-Rennen ohne Extras verfügbar. |
| Einzelrennen, Rennen gegen Computer, lokaler Wettbewerb; Rennserien mit Punkten, Preisgeld und Aufrüstung. | Unmittelbares Spielvergnügen und langfristige Motivation greifen ineinander. | Zeitfahren / Quick Race / Cup, Werkstatt und optionale Quest-Belohnungen. |
| Anzahl der Runden bzw. Rennzeit, Gegnerzahl, Eingabegeräte und weitere Parameter einstellbar. | Derselbe Inhalt kann Training, Familienrunde oder Herausforderung sein. | Regelprofile, Schwierigkeitsgrade, Assistenz, frei belegbare Steuerung. |

Belegt sind acht Grundstrecken, vier Fahrzeugmodelle und verschiedene Rennmodi im Basisspiel. Das spätere Deluxe-Angebot erweiterte die Spielvarianten; diese Erweiterungen sind nicht der MVP-Maßstab. Die Strecken in der historischen Beschreibung reichten vom kleinen Gartengelände bis zu Parcours, in denen Kurven und Bodenerhebungen statt Fallen dominierten. Quellen [1–5].

**Entscheidend für die Neuinterpretation:** Das Bild ist keine Karte, die jederzeit komplett sichtbar sein muss. Der Spielausschnitt folgt dem RC-Auto über eine wesentlich größere Karte. Spieler entdecken Hindernisse, sehen Gegner auftauchen und lernen den Streckenverlauf durch Wiederholung. Eine Mini-Map hilft bei der Orientierung, ersetzt aber nicht die sichtbare Diorama-Welt.

## 3. Core Loop und Spielmodi

### 3.1 Hauptschleife

```text
Quest / Rennveranstaltung auswählen
    -> Fahrzeug wählen und Einstellungen prüfen
    -> Strecke laden, Startaufstellung und Countdown
    -> 2–4 Minuten Rennen mit Checkpoints, Abzweigen, Hindernissen
    -> Zielfahrt, Rang / Zeit / Medaillen / Belohnung anzeigen
    -> Werkstatt (optional) oder nächste Cup-Etappe
    -> Wiederholen, neue Veranstaltung freischalten
```

Der Spieler kommt in höchstens zwei Interaktionen von einer Quest-Veranstaltung ins Rennen (Veranstaltung öffnen, Starten). Kein mehrstufiges Fahrzeugkauf-Tutorial. Ein Standardauto ist immer verfügbar. Nach einem schlechten Rennen: sofortiger Neustart, keine Wartezeit oder Kosten. Fortschritt und neue Inhalte dürfen die Einstiegshürde nicht erhöhen.

| Modus | MVP | Regeln |
|---|---|---|
| Training | P0 | Freies Fahren, Fahrzeug und Steuerung ausprobieren, kein Zeitdruck. |
| Zeitfahren | P0 | 3 Runden, Bestzeit und schnellste Runde, keine KI/Power-ups; später eigener Ghost. |
| Quick Race | P0 | Spieler + 3 KI-Autos, klassisches Rennen über 3 Runden. Wahlweise ohne Power-ups. |
| Cup | P1 | 3–4 unterschiedliche Strecken, Punkte z. B. 10/6/4/2, Gesamtwertung und Werkstatt zwischen Läufen. |
| Aufgabenrennen | P1 | z. B. Ziel in 90 s, max. 2 Kollisionen, bestimmte Tore passieren, mindestens Bronze. |
| Lokaler Mehrspieler | P2 | 2 Spieler auf einem Gerät/PC; Splitscreen, separate Kameras und Controller. |
| Online | P3 optional | Erst nach validiertem Solo-Spielgefühl; separate Netzwerkschicht und Serverautorität. |

Zeitfahren und Quick Race sind keine unterschiedlichen Engines. Ein Regelobjekt definiert Ziele, Anzahl Gegner, Runden, Zeitlimit, Power-ups und Auswertung. Der Cup orchestriert existierende Rennen.

## 4. Kamera, Grafik und Projektion

### 4.1 Koordinatensystem

Ein unabhängiges 2D-Weltkoordinatensystem (Meter oder normierte Streckeneinheiten) enthält Auto, Fahrbahn, Kollisionsgrenzen, Checkpoints, KI-Linien und Höhen. Bildschirmkoordinaten entstehen erst beim Rendern. Die Werte für Position und Höhe dürfen weder an Pixelgröße noch an Bildschirmauflösung gekoppelt sein.

Für eine orthografische schräge Ansicht bei festem Winkel:

```text
u = S * (cos(phi)*x - sin(phi)*y)
v = S * sin(alpha)*(sin(phi)*x + cos(phi)*y) - S*cos(alpha)*z
screen = (u, v) - projectedCamera + viewportCenter
```

phi: feste Drehung der Diorama-Welt (z. B. 0° oder 45°). alpha: Blickneigung über der Ebene (z. B. 55–65°). S: Basisskalierung. Alle Werte sind Content-Pipeline-Parameter; die finalen Größen werden mit Assets abgestimmt. Das Bild und die Daten müssen dieselbe Projektion verwenden. Für ein einfacheres MVP genügt x/y mit fester vertikaler Stauchung und z-Offset. **Die Projektion ist linear und überall identisch.** Keine zu Horizontpunkten verzerrten Perspektivbilder.

### 4.2 Render-Schichten

| Ebene | Inhalt | Darstellung |
|---|---|---|
| 0 | Grundfläche, Boden, Straßen, statische Beleuchtung | Opaques Hintergrundbild bzw. gekachelte Textur |
| 1 | Tiefe Flächen, Wasser, Bodenmarkierungen, Reifenspuren | Alpha-Overlays, animierte Wasser-Frames möglich |
| 2 | Niedrige Dekoration | Sortierte Sprite-Objekte, z. B. Steine |
| 3 | Autos und bewegliche Objekte | Sprites, Rotation/Ansichtsframe, Schatten getrennt |
| 4 | Erhöhte Decks, Vorderseiten, Brücken, Laub | Eigene Occlusion-/Depth-Gruppe je Objekt; verdeckt Auto nur an passender Stelle |
| 5 | Temporäre Effekte | Staub, Landungsimpuls, Konfetti, Warnsignale |
| 6 | HUD | Unabhängig von Weltzoom und Kamera |

Nicht pauschal jede Dekoration vor jedes Auto legen: nach projiziertem Fußpunkt sortieren, lokale Occlusion-Gruppen definieren. Bei einer Brücke muss das Auto unter dem Deck hinter dem Deck-Sprite erscheinen, auf der Brücke dagegen davor. Sprite-Pivots liegen am Bodenkontakt, nicht mitten im Bild. Schatten liegen auf der jeweils passenden Bodenebene und lösen sich sichtbar bei Sprüngen. Optional reduzieren halbtransparente Überhänge die Verdeckung des Spielerautos.

Für vorgerenderte Autos: 16–32 diskrete Ansichtsrichtungen, optional 2–3 Nick-/Rollzustände. Eine reine 2D-Drehung von oben ist günstiger, ein Sprite-Atlas mit mehreren Ansichten wirkt bei schräger Perspektive räumlicher. Frames nach projiziertem Fahrzeugwinkel auswählen. Räder, Glanz und Schatten können vorgerendert sein. Keine per Frame erzeugten großen PNGs.

### 4.3 Kamera folgt dem Fahrzeug (verbindlich)

- Fester Blickwinkel und feste Orientierung; nie Chase-Cam hinter dem Fahrzeug, nie zwingend Gesamtkarte.
- Startzoom so, dass ca. 25–40 Fahrzeuglängen horizontal sichtbar sind, als Tuningbasis. Auf kleinen Handys Zoom und HUD gemeinsam testen.
- Weiches Follow Target aus Position und gefilterter Geschwindigkeit; optional 10–20 % der sichtbaren Breite Vorhalteweg in Fahrtrichtung. Look-ahead bei Rückwärtsfahrt oder langsamer Fahrt reduzieren.
- Kleine Deadzone (etwa 8–12 % des Viewports); erst danach Kamerabewegung, damit Lenkzittern nicht zum Bildzittern wird.
- Frame-rate-unabhängige Glättung: camera += (target - camera) * (1 - exp(-dt / tau)), tau ungefähr 0,15–0,25 s. Kamera in Render-Frames mit interpolierter Physikposition, nicht sprunghaft je Simulationsschritt.
- Ränder über Innenbegrenzung des projizierten Kartenbilds clampen; kleine Karten bei Bedarf zentrieren. Ausreichende Randgestaltung außerhalb der Fahrbahn.
- Beim Respawn Kamera unmittelbar an die neue Position setzen oder kurz überblenden; niemals über die gesamte Karte zurückfahren.
- Option: fester weiter Zoom für barriereärmere Orientierung, reduzierter Kamera-Look-ahead und deaktivierbares Wackeln. Standard kein automatisches Schwenken/Rotieren.
- Mini-Map als aufgezeichnete Streckenlinie mit Spielerpunkt, Gegnern und Richtung; weder vollständiges Miniaturfoto noch permanente Gesamtansicht erforderlich. Kleine Mini-Map kann abschaltbar sein.

Die Kamera ist **reine Darstellung**. Sichtbarkeit entscheidet nicht über Kollision, KI, Hindernistimer oder Power-up-Respawn.

### 4.4 Asset-Pipeline

1. Originelles Streckenlayout im 2D-Editor anlegen.
2. Optional Diorama in Blender bauen oder direkt illustrieren; identische Kamera, Maßstab, Ursprung und Licht für jedes generierte Bild.
3. Export: Grundbild, separate Vordergrundelemente, Sprite-Atlas, Metadatendatei mit Pivot/Bounding-Box und eindeutigen Asset-IDs. Einheitliche Farbpalette; keine visuell dekorativen unsichtbaren Collider.
4. Strecke als Vektordaten zeichnen oder aus Autorendaten ableiten: centerline, Fahrbahnpolygone, Collision, Oberflächen, Checkpoints, Abzweige, Rampen, Ebenen, Spawn, KI-Fahrspur, Dekoanker.
5. Preview-Overlay zeigt alle Physik-/KI-Daten exakt über dem Bild. Laufzeit lädt nur benötigte Kacheln und Sprites.
6. Export als versioniertes Track-Pack mit Manifest und Prüfsumme; Originaldateien separat behalten.

Bildformat WebP (opaque), WebP/PNG mit Alpha (Sprites), Atlas-Padding gegen Texture Bleed; für Geräte mit niedriger Auflösung passende Varianten. Beispiel: 4096² RGBA kostet unkomprimiert 64 MiB GPU-Speicher, unabhängig von kleinem Dateidownload. Eine riesige Karte nicht ungeprüft als einzelne Textur packen. Hintergrund in 512–1024² Kacheln mit kleinen Überlappungen; nur sichtbare Kacheln plus Puffer vorladen. Ziel: gleichmäßige Framerate auf Mittelklasse-Handys. Renderer-Adapter z. B. Canvas2D für erste Machbarkeit oder vorhandener 2D-WebGL-Renderer der Plattform für Batching/Atlanten; Entscheidung nach Profiling, keine Festlegung auf neue Game-Engine.

## 5. Eingabe: Controller, Tastatur und Touch

### 5.1 Einheitlicher Action-Layer

Alle Adapter liefern pro Simulations-Tick dasselbe normalisierte Ergebnis:

```ts
type DriveInput = {
  throttle: number; // 0..1
  brake: number;    // 0..1
  steer: number;    // -1..1, links negativ
  reverse: boolean;
  useItem: boolean; // Edge-Event
  reset: boolean;   // Edge-Event, nur nach Race-Regel
  pause: boolean;   // Edge-Event
};
```

Keine Physik in Touch-/Keyboard-/Gamepad-Callbacks. Eingabezustand abtasten, auf zulässige Bereiche clampen, bei Verlust des Fokus oder Disconnect neutralisieren. Auto bremst kontrolliert aus, kein hängenbleibendes Gas. Pause im Offline-Modus, Multiplayer später eigene Regeln.

| Aktion | Tastatur (Default) | Controller (Default, logisch) | Touch |
|---|---|---|---|
| Lenken | A/D oder Pfeile links/rechts | linker analoger Stick / D-Pad | linke/rechte Richtungfläche oder virtueller Horizontal-Stick |
| Gas | W / Pfeil hoch | rechter Trigger | rechts gut erreichbare Gasfläche |
| Bremse / Rückwärts | S / Pfeil runter | linker Trigger | Bremse neben Gas |
| Item | Leertaste | primäre Aktionstaste | separater Item-Button mit Icon/Zustand |
| Respawn | R | sekundäre Taste gehalten | Reset im HUD, länger halten |
| Pause | Esc | Menu/Start | Pause oben |

Controller-Tasten sind semantische Aktionen, Namen nach Plattform dynamisch; Xbox/PlayStation/Nintendo-Layout berücksichtigen. Keine bestimmte physische Gamepad-Achse blind voraussetzen. Bei Browser-Implementierung Gamepad-API mit Standard-Mapping, Alternativen manuell konfigurierbar; Connection nach einer Nutzerinteraktion erkennen, Controller während des Spiels an-/abstecken; Controller-Fokus im Menü vollständig bedienen. Analogstick-Deadzone initial 0,12–0,18, normalisierte Restkurve. Trigger als analoge Achsen, digitale Alternative; kombinierte Gas/Bremse mit Bremse priorisieren.

Tastatur: Keydown/keyup in Fokus, physische WASD-Position oder frei belegbare Tasten, Pfeile gleichwertig; Tastatur-Rollover testen, Browser-Scroll verhindern nur während fokussierter Spielsituation. Digitale Lenkung über kurzen Ramp-up/down glätten, nicht wie schlagartige digitale Winkel.

Touch: Landscape-first, Multi-Touch ab Beginn, unabhängige Pointer-IDs für Gas und Lenkung, dritte Eingabe für Item/Reset; keine Scroll-/Pinch-Interaktion im Spielfeld. Große Zielbereiche (mind. ca. 48 dp, skalierbar), Safe Areas und Linkshänder-Layout, Transparenz und Haptik einstellbar. Buttons dürfen nicht am Fahrzeug kleben oder Rennen verdecken. Bei PointerCancel und App-Hintergrund alle Aktionen lösen. Option Auto-Gas, Lenkhilfe und Bremshilfe; Controller kann bei Touch-HUD-Anzeige genutzt werden, UI wechselt anhand letzter aktiver Eingabe ohne ungewollte Steuerwechsel.

### 5.2 Input-Profile und Fairness

- Gemeinsame Parameter: Steering Sensitivity, invertierte Optionen, Deadzone, digitale Rampen, Auto-Gas, optional richtungsbasierte Touch-Lenkung.
- Standard ist relative RC-Lenkung zum Fahrzeug, nicht zum Bildschirm. Optional direktionale Einsteigerhilfe wandelt gewünschte Weltrichtung in Lenk-/Gaswerte um.
- Persistenz je Nutzer und Gerätetyp, Zurücksetzen auf Default, Konfliktanzeige bei Tastenbelegung.
- Zeitfahren mit aktiviertem Assist dauerhaft markieren; separate Bestenlisten nur falls nötig. Keine versteckten Physikvorteile für ein Eingabegerät.
- Erst nach einem getesteten Beispiel für jedes Eingabegerät ist der P0-Rennloop fertig.

## 6. Fahrphysik: kontrollierbares RC-Gefühl

### 6.1 Minimalmodell

2D Starrkörperzustand je Fahrzeug: x/y, Winkel psi, vx/vy, Winkelgeschwindigkeit, Höhe z, Vertikalgeschwindigkeit vz, Zustand Boden/Luft/Erholung, aktueller Grip und effektive Fahrparameter. Beschleunigung/drehbares Fahrzeug statt direkter Sprite-Verschiebung. Simulationsuhr unabhängig vom Display: 60 feste Schritte/s (dt 1/60), Render mit Interpolation und maximal definierten Catch-up-Schritten. Bei langem Framesprung pausieren/aufholen begrenzt, keine riesigen dt-Integrationssprünge.

Aus der Orientierung: forward = (cos psi, sin psi), right = (-sin psi, cos psi). u = dot(v, forward), w = dot(v, right). Einfaches Arcade-Modell:

```text
aLong = throttle * accel * max(0, 1 - max(u,0)/vMax)
        - brake * brakeForce * sign(u) - drag * u
aLat  = -w * sideGrip * surfaceGrip
steerTarget = input.steer * turnRate * lowSpeedFactor(u) * highSpeedFactor(u)
yawRate = approach(yawRate, steerTarget, angularResponse*dt)
v += (forward*aLong + right*aLat) * dt
psi += yawRate * dt
position += v * dt
```

Bremse darf nicht durch numerisches Überschießen automatisch rückwärts fahren: bei Abbremsen Nulldurchgang clampen, Reverse erst bei fast Stillstand und weiter angeforderter Rückwärtsaktion. Grip/Trägheit getrennt tunen, z. B. keine unendliche Kurvengeschwindigkeit; seitliche Dämpfung darf w nicht in einem Schritt über Null schießen. Niedrige und hohe Lenkgeschwindigkeit kontinuierlich begrenzen. Wände über Swept Circle/Capsule und Kollisionsnormale auflösen; relative Impulse zwischen Fahrzeugen nach inverser Masse, niedrige Restitution; Kollisionskorrektur verhindert Durchtunneln. KI fährt nach derselben Physik, nicht via Positions-Teleport.

### 6.2 Fahrzeuge (eigene Startwerte)

Normierte Größen, nicht aus dem historischen Spiel übernommen:

| Archetyp | vmax m/s | Beschleunigung | Lenkung | Grip | Masse | Stabilität |
|---|---:|---:|---:|---:|---:|---:|
| Spurflitzer | 7,2 | 7 | 1,15 | 1,00 | 0,85 | 0,80 |
| Allrounder | 6,4 | 7,5 | 1,00 | 1,10 | 1,00 | 1,00 |
| Rally-Floh | 6,8 | 8 | 0,90 | 1,00 | 0,90 | 0,95 |
| Gelände-Koloss | 5,7 | 8,5 | 0,85 | 1,20 | 1,45 | 1,25 |

Leichte Fahrzeuge sind schneller und agiler, verlieren bei Zusammenstößen eher die Linie. Schwere Fahrzeuge bleiben stabil, sind aber auf langen Geraden nicht am schnellsten. Landungen, Sprungweite und eventuelles Kippen vom Impuls, Geschwindigkeitswinkel und Stabilitätsparameter ableiten, nicht von Zufall. Werte durch Playtests auf unterschiedlichen Strecken ausgleichen. Kein Fahrzeug darf alle anderen dominieren.

### 6.3 Untergründe, Höhe und Brücken

- Asphalt / Holz: Grip 1,0; Gras: 0,8 und mehr Widerstand; Kies: 0,65; nasse Zone: 0,5; Matsch: reduzierte Maximalgeschwindigkeit. Werte sind Tuningvorschläge, Übergänge kurz glätten.
- Höheninformationen separat speichern: flache Ebenen sowie Rampen mit Start-/Endhöhe und Richtung. Beim Verlassen einer Abflugkante vz aus der Rampenneigung und Vorwärtsgeschwindigkeit ableiten, z mit vereinfachter Gravitation integrieren. In Luft lateral deutlich weniger Grip, begrenzte Steuerwirkung; bei Landung Geschwindigkeit reduzieren abhängig vom Einschlag.
- Brücke: gleicher x/y-Bereich kann zwei Ebenen haben. Track-Segment und supportSurfaceId bestimmen die befahrbare Höhe; bei Wechsel nur über definierte Rampen/Gates. Kollision von Objekten nur wenn Höhenintervalle überlappen und Ebenen kompatibel sind. Kein Fahrzeug springt automatisch auf das Deck, weil ein Bild darüber liegt.
- Kippen simuliert als kurzzeitiger Verlust der Kontrolle mit Recovery-Timer, optional automatisches Aufrichten; kein vollständiger 3D-Körper erforderlich.
- Steckenbleiben/Verlassen gültiger Fahrbahn: nach 1–2 s Stillstand mit Gas bzw. eindeutiger Offtrack-Zone Reset anbieten. Safe Spawn auf letztem gültigen Checkpoint oder validem Streckensegment mit Fahrtrichtung; kein Rennfortschritt durch Reset, kurze Kollisionsimmunität, Zeitstrafe als Regel.

## 7. Strecke als Datenmodell, nicht als Pixeltest

Ein Bild alleine weiß nicht, ob eine Straße befahrbar ist. Für das Racing-Modul müssen Strecken logisch und visuell getrennt modelliert werden.

| Datenelement | Zweck |
|---|---|
| bounds | Physik- und Kameraausdehnung |
| route graph | Hauptpfad + explizite erlaubte Abzweige, Richtungen und Verbindungen |
| centerlines & widths | KI-Führung, Projektion des Fortschritts, Straßenbreite |
| driveable polygons | befahrbare Grenzen, optional Gelände außerhalb mit Widerstand |
| barriers | Kollisionssegmente/-polygone mit Material/-Ebene |
| surface zones | Grip und Rollwiderstand |
| ramps / supports | Höhe, Decks und zulässige Übergänge |
| ordered checkpoint gates | Reihenfolge, Fahrtrichtung, Ebene, Rundenzählung |
| spawnGrid / recoverySpawns | sichere Start- und Reset-Positionen |
| pickups / hazards | Aktivierung, Respawn, Phasen, visuelle Zuordnung |
| render manifest | eigentliche Assets, Projektion, Z-Order, Tile-Index |
| rules | Runden, Gegner, Zeitlimit, erlaubte Power-ups |

### 7.1 Beispielstruktur (vorgeschlagenes internes Schema, kein bestehendes Questoria-Schema)

```json
{
  "schemaVersion": 1,
  "trackId": "garden-workshop-01",
  "trackVersion": 1,
  "bounds": { "width": 60, "height": 42 },
  "projection": { "scale": 64, "yawDeg": 0, "tiltDeg": 60 },
  "route": {
    "startGate": "finish",
    "requiredGates": ["g1", "g2", "g3"],
    "segments": [
      { "id": "s1", "from": "finish", "to": "g1", "level": "ground", "centerline": [[6,6],[24,6],[24,14]], "width": 2.4 },
      { "id": "shortcut", "from": "g1", "to": "g2", "level": "ground", "centerline": [[24,14],[30,18],[36,22]], "width": 1.6 }
    ]
  },
  "surfaces": [
    { "id": "wet-wood", "material": "wet", "level": "ground", "polygon": [[8,7],[13,7],[13,9],[8,9]] }
  ],
  "rules": { "laps": 3, "opponents": 3, "items": true },
  "renderManifest": "garden-workshop-01.layers.json"
}
```

Das Beispiel zeigt nur die Struktur (kein vollständiger Rundkurs). Produktion: JSON Schema mit required fields, Grenzen, referenzieller Integrität; Track-Validator muss geschlossenen Hauptkurs, Reihenfolge, alternative legale Routen, Startgrid, Ebenen, befahrbare Breite, Spawn-Freiheit, Asset-Zuordnung und Gate-Erreichbarkeit nachweisen.

### 7.2 Gültige Runden und Rang

- Checkpoint-Gates sind gerichtete Liniensegmente in einer Support-Ebene. Physikposition zwischen vorherigem und aktuellem Tick gegen Gate schneiden; Vorzeichen/Fahrtrichtung testen; bloßes Stehen auf Linie zählt nicht.
- Startlinie zählt Runde erst nachdem alle Pflichtgates in korrekter Reihenfolge passiert wurden. Verhindert Rückwärtsfahrt, Abkürzen quer durch Karte und mehrfaches Kreisen um Ziellinie.
- Für erlaubte alternative Streckenpfade passende Gate-Gruppen oder Route-Segmente definieren; alternative Strecke muss zum selben nächsten Gate führen. Keine allgemeine freie XY-Nähe als Fortschrittsbeweis.
- Jede Auto-Route bezieht sich auf aktuell gültiges Segment, lokales Bogenmaß und Gate-Index. Rang: abgeschlossene Runden, Gate-Phase, vergleichbarer normierter Segmentfortschritt, Tiebreaker nach Splitzeit. Bei langen und kurzen Abzweigen Segmentfortschritt zwischen identischen Gates normalisieren; Rang im Split kann approximiert sein, Finish nach echter Zeit.
- Bei kreuzenden Strecken Projektion auf gerade aktives Segment einschränken, nicht nächstgelegene beliebige Linie. Layout mit Achterkreuzung oder Brücke muss gegen falsche Fortschritte getestet werden.
- Unfall/Reset: letzter bestätigter Gate-Index bleibt, kein Vorwärtssprung in Rang. Rückwärtsfahrt über mehrere Gates optional Warnung, nicht automatische neue Runde.
- Ergebnis: Finish-Reihenfolge, Race-Time, gültige Runden, schnellste Runde, DNF/Abbruch, optionale Aufgabe-Metriken. Pause stoppt Uhr in Offline-Rennen.

## 8. Hindernisse, Power-ups und Spielwelt

Das Diorama soll leben. Animierte Dekoration darf nur dann mit Physik interagieren, wenn sie ein ausdrücklich definiertes Hazard-Objekt ist. Sonst bleibt sie visuell. Ein umfallender Karton ist interessanter als eine abstrakte rote Fläche.

### 8.1 Eigene Spielzeug-Hindernisse

| Objekt | Vorwarnung | Effekt | Gegenplay |
|---|---|---|---|
| Gartensprenger | hörbares Klicken + Markierung | kurz nasser Gripbereich | Timing oder sichere Außenspur |
| Hängendes Stoffband | Pendelbewegung | seitlicher Stupser | Lücke zwischen Schwingungen |
| Rollender Spielball | sichtbarer Ball vor Einfahrt | kurzer Kontaktimpuls | bremsen/ausweichen |
| Klappbare Bastelrampe | gut sichtbare Markierung | Sprung und möglicher Kurswechsel | Geschwindigkeit dosieren |
| Ventilator im Hobbyraum | rotierendes Windrad, Staub | seitlicher Windimpuls | innen halten oder abwarten |
| Murmelbahn-Kreuzung | rollende Murmeln sichtbar | kurzer Slalom-Zwang | Lücke erkennen |

Alle Hindernisse verwenden Zustandsmaschine: idle -> warning -> active -> cooldown. Zeitplan seedbasiert oder deterministisch, nicht durch Kamera getrieben. Kollisionszone und Animationsphase synchron. Warnsignal auch für Spieler mit deaktiviertem Ton, Farbsinn-Einschränkungen oder reduzierten Effekten erkennbar. Kein langes Eingabeblockieren und keine Zufallstode. Erste Strecke höchstens zwei einfache Hazards, spätere kombinieren. Mindestens eine Strecke als pure Fahrtechnikstrecke ohne aktive Fallen.

### 8.2 Power-ups

P0 zunächst **nur Boost**. P1 zusätzliche eigene Effekte, kein historisches Interface kopieren:

| Item | Startparameter | Tradeoff |
|---|---|---|
| Schnellladeimpuls | +25 % vmax für 1,3 s | vor enger Kurve riskant |
| Grip-Kapsel | +30 % Seitengriff, Wasser-Dämpfung reduziert für 2 s | sinnvoll bei Kies/Nässe |
| Stoßschutz | nächster kleiner Kontakt in 3 s abgeschwächt | situativ |
| Seifenfleck | kurzer rutschiger Boden hinter dem Fahrzeug | Sichtbarkeit und Ausweichmöglichkeit |
| Mini-Magnet | temporäre Aufnahme nahe gelegener Bonusmarker | optional für Aufgabenrennen |

Spawnpunkte klar sichtbar, ein Slot pro Auto; Pickup bei freiem Slot, optional gleiches Item bis max. 2 stapelbar. Bei anderem Item MVP vorhandenes behalten (kein überraschender Verlust). Cooldown 5–8 s je Marker als Startwert; Zeitfahren standardmäßig deaktiviert. Verfügbarkeit wird je Simulationsuhr geprüft, nicht je Renderframe. Effekte enden deterministisch, Zustandswechsel und Animationen müssen reversibel sein. Keine echte Waffen-/Sprengstoffmechanik nötig, harmlose Toy-Effekte reichen.

## 9. Gegner-KI ohne KI-Modell im Spiel

Kein generatives Modell im Rennen. Klassische deterministische Fahr-KI genügt.

1. Wähle Route und Look-ahead-Punkt auf dem Centerline-Pfad, abhängig von Geschwindigkeit (z. B. 2–5 Fahrzeuglängen voraus).
2. Steer-Fehler = kürzeste Winkeldifferenz zwischen Vorwärtsvektor und Zielrichtung. PD-Regler bzw. Pure Pursuit in normalisierten Lenkeingang übersetzen.
3. Zielgeschwindigkeit aus Krümmungsradius und Grip, zusätzlich als authored speedLimit vor Rampen und Hazards. Bremsweg über a = Bremsverzögerung abschätzen.
4. Überholen: alternative laterale Spur-Offets prüfen, lokale Hindernisse/Autos anhand räumlicher Hash-Grid-Nachbarschaft antizipieren; Projektion innerhalb gültiger Straßenbreite. Notfalls Geschwindigkeit reduzieren statt blind durch andere Autos zu fahren.
5. Hazards: innerhalb eines Reaktionshorizonts Warn-/Aktivphase berücksichtigen; je Schwierigkeit variierende Reaktionszeit und Fehlerquote. KI benötigt dieselben sichtbaren Anhaltspunkte wie Spieler.
6. Item-Nutzung: Boost auf Gerade, Grip vor Nässe, Schutz vor Gefahren. Regelbasiert mit Seed, kein LLM.

Schwierigkeit über Reaktionsverzögerung, Zielgeschwindigkeit relativ zur realen Fahrzeugfähigkeit, Genauigkeit und Mut beim Überholen. Nicht über unsichtbare Geschwindigkeitsboni oder Teleportation. Assistenz für Spieler getrennt von KI-Profil. Starkes Rubberbanding vermeiden; optional sanfte Anpassung zwischen Rennen. Debug: Spur, Look-ahead, Soll-/Ist-Geschwindigkeit, Gate-Index, stuck timers.

## 10. Level-Design und eigenständige Inhalte

### 10.1 Drei Strecken für den ersten Release

1. **Hinterhof der Bastler** (P0) – breiter Lernkurs aus Gartenweg, Pflanztischen, Holzsteg und einer kleinen bewässerten Zone. Zwei einfache U-Kurven, eine optionale sichere Abkürzung, kleiner Sprung. Runde 25–40 s, ca. 2–3 Minuten Rennen. Lebende Umgebung, kein Nachbau des Schaubilds von 1999.
2. **Werkbank-Chaos** (P1) – Leisten, Kisten, Werkzeugschalen und Karton-Tunnel. Eine echte zweistöckige Kreuzung mittels getrennten Ebenen, enge Kurven und eine bewegte Bastelrampe.
3. **Mini-Parcours am Fenster** (P1) – Brettmodule, kleine Schanzen, Kies und S-Kurven. Keine aktiven Hazards; Skill-Strecke für Driftlinie und saubere Landung.

Spätere Varianten: Winterlandschaft auf Fensterbank, Jahrmarktmodell, Dachterrasse mit Pflanzkästen, Werkstatt eines fiktiven Questoria-Bewohners, Park-Miniatur ohne geschützte Marken. Jedes Thema bekommt eine neue spielerische Idee, nicht nur neue Hintergrundfarbe.

### 10.2 Richtlinien für Designer und Content-Autor

- Jede Strecke hat klare Orientierungspunkte, visuelle Fahrtrichtung, ausreichend Kontrast zwischen Straße und Dekoration und mindestens eine Passage ohne Ablenkung.
- Gefahren erst nach Lernpassagen kombinieren. Niemals unvermeidbares Hindernis direkt hinter Kurve, das auf dem gewählten Kameraausschnitt erst zu spät sichtbar wird.
- Engstellen mindestens ca. 1,5 Fahrzeugbreiten bei Einfahrt; normale Straße 3–4 Fahrzeugbreiten. Startgitter breiter als vier Autos inkl. Abstand oder gestaffelte Reihen.
- Risiko-Abkürzungen sparen höchstens einige Sekunden bei sauberer Fahrt; Fehlschlag kostet Zeit. Legale Route über alternative Segmente validieren, keine versteckten Abkürzungen durch Kollisionsfehler.
- Asset-/Layout-Autor kann Visuals austauschen, ohne die Simulationsdaten zu verändern. Kollisionsdaten versionieren, wenn sich Geometrie ändert.
- Level-Editor mit Layer-Toggle, Polygon-/Gate-Editor, Spline, KI-Vorschau, Elevation-Debug, Spawn-Validator und Test Drive. Initially JSON + externer Editor ausreichend; native Questoria-UI nach erfolgreicher Runtime.

## 11. Fortschritt und Belohnungen

Werkstatt: schneller visueller Fahrzeugwechsel, Lackierungen, Reifen, Motor-/Antriebs- und Fahrwerksoptionen. P0 alle vier Grundarchetypen spielbar; keine Grind-Sperren in der Testphase. P1 kurze Cup-Progression mit maximal drei Stufen pro Upgrade. Jede Änderung zeigt +/− an Handling, vmax, Beschleunigung, Masse/Stabilität; kein Upgrade um jeden Preis kaufen müssen.

Beispiel eigene Währung Rennmarken: Bronze/Silber/Gold 20/30/50 beim Erstabschluss, Wiederholung begrenzt oder nur kosmetischer Score. Cup-Sieg zusätzliche 40. Kosten Tuning-Stufe 1 ca. 50–70, nicht mehrfach so hoch wie Cup-Gesamtbelohnung. Keine Lootboxen oder Echtgeldvorteile; kosmetisch optional. Alle Zahlen Balancing-Hypothesen. Zeitfahren/vergleichbare Rangliste über identisches Regel- und Fahrzeugprofil. Eigene Rennmarken besser als sofortige direkte Integration in eine vorhandene Questoria-Hauptwährung: verhindert Farming andere Quests und lässt Balancing isoliert testen.

Missionsziele z. B. „beende ein Rennen“, „Bronze auf der Gartenstrecke“, „fahre eine Runde ohne Reset“, „gewinne einen Cup“, „fahre mit drei Archetypen“. Abbruch oder Pause erzeugt keine Reward-Auszahlung. Belohnung idempotent nach Race-ID/Mission-ID; Retry ohne Doppelbuchung.

## 12. Questoria-Integration und MCP-Vertrag

Unterscheide **Content-Authoring** von der **Echtzeit-Runtime**. Der verfügbare Questoria-MCP beschreibt aktuell u. a. get_capabilities, get_schema, list_worlds, get_world, begin_draft, apply_changes, upsert_content, upsert_mission und validate_draft. Ein erfolgreicher Capabilities-Abruf war wegen abgelaufener Verbindung nicht möglich. Deshalb sind aktuelle Eventtypen, Schema-Support und Frontend-/Backend-Technik **nicht verifiziert**. Kein neuer Content-Typ wird fälschlich als bereits vorhanden vorausgesetzt. Vor Umsetzung die tatsächliche Syntax in get_schema und im Repository prüfen.

### 12.1 Architekturvorschlag

```text
Questoria Welt/Gebiet/Mission
    -> Minigame Host (Lifecycle, Auth, Save, Rewards)
      -> Racing Session (Manifest + Regelprofil)
        -> Input, Simulation, Race state, KI, Hazard-System
        -> 2D Renderer + Kamera + HUD
      <- RaceResult / Eventadapter
    -> validierte Missionsauswertung, idempotente Belohnung
```

Runtime läuft während des Rennens lokal im Client (oder vorhandener Questoria-Host-Engine), nicht als Folge tausender MCP-Aufrufe. MCP dient Content-Erstellung, Validierung und optional administrativer Verwaltung. Keine LLM-Entscheidungen oder Pro-Tick-Netzwerkrequests. Keine eigenständige Registrierung/Bezahlfunktion innerhalb des Spiels.

Vorgeschlagene Content-Typen als Schema-IDs (Namen erst nach Abgleich festlegen):
- racing.track (Referenz Track-Pack, Version, Asset-IDs, Schwierigkeitsgrad)
- racing.vehicle (Physikwerte, erlaubte Teile, Sprite-Atlas)
- racing.ruleset (Modus, Runden, KI, Assistenz, Hazard-/Item-Regeln)
- racing.cup (Liste aus Track-Version + Regelprofil, Punkte-/Freischaltregeln)
- racing.challenge (Missionsziel- und Threshold-Referenzen)
- racing.rewardProfile (Belohnungsregeln, Kampagnenlimits, serverseitig kontrolliert)

MCP-Workflow idealerweise: capabilities -> get_schema -> begin_draft -> apply_changes mit Revision/Idempotency-Key -> validate_draft fast und full -> menschliche Veröffentlichung nach vorhandenem Questoria-Prozess. Falls neue Typen nicht unterstützt werden, zuerst Engine und Schemas implementieren, anschließend Content erstellen. Nicht mit unvalidiertem beliebigem JSON die vorhandenen Typen überladen.

### 12.2 Ereignisse und Ergebnisvertrag (Vorschlag, noch nicht live)

```json
{
  "event": "racing.completed",
  "eventVersion": 1,
  "raceId": "uuid-issued-by-host",
  "trackId": "garden-workshop-01",
  "trackVersion": 1,
  "rulesetId": "quick-race-v1",
  "simulationVersion": "1.0",
  "mode": "quick_race",
  "vehicleId": "allrounder",
  "rank": 2,
  "lapsCompleted": 3,
  "durationMs": 106480,
  "bestLapMs": 34760,
  "resets": 0,
  "assists": ["auto_throttle"],
  "outcome": "finished"
}
```

Host generiert Race-ID, bindet Nutzer-/World-Identität und erlaubtes Regelprofil, Track- und Sim-Version. Ergebnis validiert auf nichtnegative Zeit, Rundenanzahl, Rang, erlaubte Vehicle/Ruleset/Assists; akzeptiert nur ein terminales Event je Race-ID; vertrauenswürdige Missionsauswertung statt direkter Client-Buchung. Nutzer-/Tenant-Scope wie im restlichen Questoria. Events z. B. racing.started, racing.completed, racing.aborted, racing.cup_completed. Keine Events mit tausend Framepositionen versenden.

Offline-fähiges Training kann direkt lokal laufen, Rewards transparent als pending markieren bis Sync. Clientseitig gemeldete Ergebnisse sind für kompetitive Rankings nicht vertrauenswürdig. P0 persönliche Bestzeiten lokal oder unranked; für öffentliche Rangliste P2 zusätzlich plausibilisierten Input-Replay mit festem Seed, Version, festem dt und serverseitiger Nachsimulation oder Serverautorität. Determinismus über Plattformen messen; erst dann als Sicherheitsmechanismus einsetzen. Replay/Telemetry datensparsam und mit begrenzter Retention. Keine personenbezogenen Daten im öffentlich herunterladbaren Track-Pack.

### 12.3 Rollen, Verwaltung und Schnittstellen

- Spieler: Rennen starten, eigene Steuerungsprofile, eigene Fortschritte und freigeschaltete Fahrzeuge. Nur die ihm tatsächlich zugänglichen Welten und Releases.
- Autor: autorisierte Strecken, Fahrzeuge, Challenges und Cups in Drafts erstellen, editieren und validieren; keine fremden Spielstände lesen oder manipulierbare Rewards direkt auszahlen.
- Admin: vorhandenes rollenbasiertes Rechte-/Toolmodell verwenden, Inhalte moderieren, Draft-Änderungen und Versionen prüfen, Belohnungs-/Balancingprofile verwalten, Ergebnisfehler nachvollziehen, begründet korrigieren oder Ranglisten zurücksetzen; Audit-Log und versionierte Aktionen.
- Konsistente MCP-Freigaben gemäß Questoria-Rolle: keine zusätzlichen Race-spezifischen Zustimmungsdialoge beim normalen Login. Default innerhalb tatsächlicher Rollen-/Mandantenrechte, nachträglich im Profil oder Admin-UI einschränkbar; Enforcement serverseitig. Content- und Admin-Tools sind keine Berechtigung, Spielergebnisse beliebig zu fälschen.
- Keine App-/MCP-Funktion erweitern oder produktive Daten verändern durch dieses Dokument. Das ist Implementierungsauftrag für Codex, kein Auftrag zur Veröffentlichung.

## 13. Umsetzung in Phasen

| Phase | Ergebnis | Akzeptanzkriterium |
|---|---|---|
| P0.1 Greybox | 2D-Physik, ein Layout, ein Controller-unabhängiger Inputlayer | Fahrzeug rundet, bremst und kollidiert reproduzierbar; Touch, Keyboard, Controller in Landscape. |
| P0.2 Diorama | Bildschichten, Follow-Camera, Sprung, Hindernis, 4 Fahrzeuge | eine sichtbar scrollende, atmosphärische Strecke; Sprite-/Collider-Overlay stimmt; 60 FPS Ziel auf Testgerät. |
| P0.3 Rennen | 3 KI, Checkpoints, Zeitfahren, Quick Race, Boost | 10 aufeinanderfolgende vollständige Rennen ohne ungültige Platzierung, Stuck-Loops oder Doppelrunde. |
| P0.4 Host | Start-/Ergebnis-Schnittstelle, Mission mit Reward | echte Questoria-Integration (Schema verifiziert); keine doppelte Belohnung beim Retry. |
| P1 | Cup, neue Strecken, Werkstatt, weitere Hazards/Items, Authoring | neue Strecke aus Daten/Assets ohne Runtime-Codeänderung; Cup über Neustart hinweg fortsetzbar. |
| P2 | Optionale lokale Mehrspieler-/Ghost-/Rankings, Editor-UI | getrennte Kameras und Eingabelayer; Ghost/Leaderboard Fairness; keine UI-Regressions. |
| P3 | Optional Online | gesonderte Entscheidung; Latenz, Serverautorität, Kosten, Moderation. |

**Empfehlung zur Reihenfolge:** Erst 5 Minuten tatsächlichen Fahrspaß. Eine Greybox mit Tasten/Touch/Controller, dann ein einziges schönes Diorama. Weder 30 Fahrzeuge noch eine neue 3D-Engine noch Online-Multiplayer vor dem ersten funktionierenden Rennen.

### 13.1 Codex-Aufgabenpakete

- **ADR-Racing-01:** existierenden Questoria-Host, Renderer, Schema-Registry, Mission/Event-Pipeline, Storage und Tests identifizieren. Empfehlung 2D-Adapter, keine parallele Engine unnötig einführen.
- **RACE-01:** reine Simulation und Input-Schnittstelle ohne UI; Unit-/Property-Tests für Beschleunigung, Kontakt, Gate-Intersektion, Finish und deterministische Seeds.
- **RACE-02:** Debug-Rendering und Track-Format samt Validator; eine geschlossene Strecke mit Ausweichroute, Startgrid und Kollisionslayer.
- **RACE-03:** Camera, Layer-Renderer, Sprite-Atlas, Mini-Map und HUD. Vorgerenderte Beispielgrafiken original erstellen; Sichtbarkeit/Depth testen.
- **RACE-04:** Controls inkl. Remapping, Fokusverlust, Multi-Touch, Controller-Hotplug und Touch-Layouts.
- **RACE-05:** AI und Race-Director, Ergebnisse, Reset, Items/Hazards, Schwierigkeitsprofile.
- **RACE-06:** Questoria-Adapter und Host-Ereignisse, Nutzerrechte, idempotente Rewards; Test/Draft statt produktivem Release.
- **RACE-07:** Track-Pack Authoring-Vorschau, Original-Diorama, Player-Tests und Geräteprofiling.

## 14. Testmatrix und Abnahme

| Bereich | Konkreter Test / erwartetes Ergebnis |
|---|---|
| Fahrgefühl | 10 Anfänger fahren 3 Runden; mindestens 8 schaffen regulär das Ziel ohne Erklärung außerhalb des Minigames (Zielwert). Fortgeschrittene verbessern Rundenzeiten. |
| Input | Gleiche aufgezeichnete Inputwerte unabhängig von Adapter ergeben gleiche Simulation; gleichzeitig Gas+Lenken+Item per 3 Touchpunkten funktioniert. |
| Tastatur | A+D, Bremsen, Tastenwechsel, Fokusverlust, Remap; kein Scroll, kein festhängendes Gas. |
| Controller | Stick/Trigger, D-Pad, Pause, Disconnect/Hotplug im Rennen, Menübedienung ohne Maus; neutrale Eingaben nach Trennung. |
| Touch | PointerCancel, App-Wechsel, Rotation/Safe Areas, 2–3 gleichzeitige Finger, Linkshänder, große Controls; keine unerwarteten Zoom-Gesten. |
| Timing | Vergleich 30/60/120 Display-FPS; gleiche Sim-Ticks und identische Rundenwertung (plattformintern), keine dt-Sprünge. |
| Kamera | Auto durchgehend sichtbar, folgt über größeren Ausschnitt; Kartenränder, Rückwärtsfahrt, Respawn, Jump, reduzierter Motion-Modus. Kein Rotieren der Projektion. |
| Geometrie | 100 Kollisionen mit Wänden, schnelle Fahrt und Sprung; kein Durchtunneln, keine unsichtbaren Wände, Korrektur ohne spürbares Zucken. |
| Layering | Fahrzeug unter Brücke verdeckt, oben sichtbar; Höhenkollision nur gleiche Höhe; Busch-Überhänge und Schatten passend. |
| Gates | Rückwärts über Ziellinie, Überspringen eines Gates, mehrfaches Überfahren desselben Gates, Reset im Gate, korrekter Shortcut und Achterkreuzung. Keine falsche Runde. |
| KI | 100 automatisierte Rennen je Strecke/Skill; >95 % Finisher, keine dauerhaft steckenden Gegner; keine Regelverletzung oder Teleports zur Positionsverbesserung. |
| Hazards | Abseits Kamera korrekt aktiv, Vorwarnung synchron, deaktivierte Hazards wirkungslos, Kollision räumlich konsistent. |
| User-Scope | Unautorisierter Zugriff auf fremde Race-ID oder Reward blockiert, alte Version abgelehnt oder sauber migriert. |
| Retry | Ereignis zweimal senden, Reward genau einmal; Abbruch und Pause ohne unerlaubten Fortschritt. |
| Geräte | Android-Mittelklasse, iOS Safari oder vorhandener iOS-Host, Desktop Chrome/Firefox, Controller; Landscape 16:9/20:9, kleinere Displays. |
| Performance | Ziel 60 FPS, p95 Framezeit ≤ 16,7 ms auf festgelegtem Referenzgerät, keine langen Tile-Decode-Hitches; wenn unterschritten: Detailstufen statt Physik zu vereinfachen. Messung und Geräte dokumentieren. |
| Barrierearme UX | Symbole nicht nur farblich unterscheiden, Screen-size/Layout skalierbar, Sound/Haptik/Bewegung separat einstellbar, Pausieren und Neustart gut erreichbar. |

Zielwerte sind anzustrebende Abnahmegrenzen, keine bereits erzielten Testergebnisse.

## 15. Referenzen und offene Punkte

Historische Referenzen (abgerufen 25.12.2026):
1. [Sierra Chest – 3-D Ultra Radio Control Racers, Spielüberblick](https://sierrachest.com/index.php?a=games&fld=general&id=111&title=radio-control-racers): Einordnung Base Game, Fahrzeuge, Rennen und Deluxe-Kontext.
2. [Sierra Chest – Fahrzeuge, Strecken und Power-ups](https://www.sierrachest.com/index.php?a=games&fld=walkthrough&id=111&pid=32&title=radio-control-racers): archivierte Beschreibung unterschiedlicher Fahrcharaktere, Streckenlogik und Extras.
3. [Sierra Chest – Einzelrennen und lokaler Wettbewerb](https://sierrachest.com/index.php?a=games&fld=walkthrough&id=111&pid=20&title=radio-control-racers): Vergleich der Rennarten, KI-Gegner und Splitscreen.
4. [MobyGames – 3-D Ultra Radio Control Racers](https://www.mobygames.com/game/3044/3-d-ultra-radio-control-racers/): Titelidentität, 1999, alternative Titel, orthografisch wirkende erhöhte Sicht.
5. [Sierra Chest – Deluxe Traxxas Edition](https://sierrachest.com/index.php?a=games&fld=walkthrough&id=250&title=radio-control-racers-traxxas-edition): Varianten der Einstellungen im späteren Release.
6. Visuelle Referenz: vom Herausgeber bereitgestelltes historisches Spielbild, nur zur Analyse. Korrektur des Herausgebers: Kamera folgte dem Fahrzeug und zeigte jeweils einen Ausschnitt der größeren Gesamtkarte. Wunsch: übereinandergelegte Bilder und berechneter Streckenverlauf, keine komplexe 3D-Laufzeitgrafik. Tastatur, Controller und Touch von Anfang an.

Die historischen Quellen sind Sekundärarchive/Spielbeschreibungen; keine Aussage über interne Algorithmen, Dateiformate oder tatsächliche Werte des damaligen Herstellers. Die technischen Vorschläge sind originäres Design.

Vor Beginn des Codex-Implementierungslaufs im Questoria-Code klären:
- Welche Frontend-Technik und welcher Renderer sind bereits vorhanden?
- Welche Runtime-/Minigame-Extension-Points, Missionsschemata und Eventverträge existieren?
- Welche Rechte, Content-Referenzen und Asset-Uploads erlaubt die aktuelle Questoria-Version?
- Wie soll der erste Release in einer bestehenden Welt eingebunden werden, welche Belohnungswährung soll verwendet werden?

Die Antwort auf diese Fragen ändert nicht den gewählten Spielkern. Der Auftrag bleibt: **scrollendes 2,5D-Miniatur-Diorama mit berechneter 2D-Fahrbahn und RC-Fahrphysik, drei gleichwertigen Eingabearten und einem datengetriebenen Rennen, das später in vielen Questoria-Welten wiederverwendet werden kann.**

