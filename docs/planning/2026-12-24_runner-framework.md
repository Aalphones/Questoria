# Runner-Framework: Lauf- und Flugspiel

Stand 24.12.2026. Von Sascha zur Aufnahme in die Planung eingereicht. Der Entwurf steht ab „0 · Entscheidungsvorlage“ unverändert. Er ist die Vorlage für M5 im [Masterplan](QUESTORIA_2_MASTERPLAN.md), kein freigegebener Umsetzungsplan: Vor dem Bau wird er in Phasen ausgeplant, erst dann gilt der darin genannte „Auftrag für Codex“.

## Einordnung in die bisherige Planung

- Ein Eventtyp `runner` für Boden und Flug ersetzt den bisher geplanten Namen `traversal_3d` und das eigene Flugmodul.
- Der Flug mit Spuren, festen Höhen und Fernkampf wandert von M6 nach M5. Die freie Steuerung im Flugkorridor bleibt M6, als weiteres Bewegungsprofil desselben Events.
- Netzschwingen bleibt in M6. Der Entwurf behandelt es nicht.
- Die Reihenfolge der Meilensteine bleibt. Der Tor-Läufer ist nicht Teil des [Spielausbaus](2026-12-24_spielausbau/README.md); ob er auf demselben Kern entsteht, klärt das Ausplanen dieses Entwurfs. Rahmen, Weltkleid, Kräfte und Klang kommen aus dem Spielausbau.

## Beim Ausplanen zu berücksichtigen

- Für Jump and Run und Probestück gibt es schon feste Rechenschritte und eine Steuerung: `frontend/src/app/features/events/platformer/fixed-step.ts` und `controls.ts`. Der Entwurf nennt sie nicht. Vor neuem Code auf Wiederverwendung prüfen. `controls.ts` kennt Tasten und gedrückte Flächen, keine Wischgesten: Die Wischsteuerung aus § 3.2 wird neu gebaut.
- Unspielbare Strecken prüft der Entwurf erst beim Spielen im Browser. Der Masterplan verlangt die Ablehnung vor der Veröffentlichung (§ 8). Offen.
- Zusätzlich zum Entwurf gilt die Checkliste je neuem Eventtyp aus dem [Spielausbau](2026-12-24_spielausbau/README.md#checkliste-je-neuem-eventtyp). Sie nennt Stellen im Backend, die im Entwurf fehlen.
- Am 24.12.2026 im Code nachgesehen: `frontend/package.json` enthält keine Babylon-Abhängigkeit, die Typ-Tabellen sowie `bindFinish`, `eventSeed` und `assetUrl` gibt es. Die übrigen Angaben des Entwurfs zum Bestand sind nicht nachgeprüft.

# 0 · Entscheidungsvorlage

**Version 0.1 \| Entwurf zur Freigabe \| Stand 24.12.2026**

**Ziel:** ein einziges wiederverwendbares Gameplay-Event `runner`, mit dem Creator bodengebundene, fliegende und später weitere Action-Abenteuer aus Content konfigurieren. Die Welt kommt auf den Spieler zu; dieser weicht aus, sammelt, kämpft und erfüllt Ziele. Die bestehende Mission bleibt eine Eventliste. Kein separates Spielportal, kein zweiter Spielstand, kein neues Gameplay-Backend.

| **Entscheidung**  | **Festlegung**                                                                                            |
|-------------------|-----------------------------------------------------------------------------------------------------------|
| Einbindung        | Neues Gameplay-Event `runner` (Vorschlag), lazy geladen wie andere Eventtypen                             |
| Darstellung       | Babylon.js / WebGL2 gemäß bestehendem ADR-032, nicht Three.js                                             |
| Core              | Reines TypeScript, renderer- und Angular-unabhängige Simulation                                           |
| Erstes Inkrement  | Ground Runner: drei Spuren, Sprung, Rutschen, Sammeln, endliche Strecke                                   |
| Zweites Inkrement | Flight Runner: Spuren und Höhe, Fernkampf; derselbe Core                                                  |
| Plattform         | Bestehende Event Engine, ContentService, Release-Bindung und Weltfortschritt                              |
| Performance       | Zieltablet mindestens 30 FPS / p95 ≤ 33,3 ms (Ist-Vertrag); 60 FPS als Runner-Ziel auf geeigneten Geräten |
| Abnahme           | Lint, Build, Schema-Prüfung, manuelle Geräteabnahme; kein neues Test-Framework                            |

**Leseschlüssel:** **\[IST\]** = im Repository gelesen (Code oder verbindliche Dokumentation); **\[SOLL\]** = vorgeschlagener Runner-Vertrag, nicht implementiert; **\[OFFEN\]** = vor oder während Umsetzung zu entscheiden bzw. durch Messung zu bestätigen. Alle Zahlen des Runner-Tunings sind Startwerte, keine bereits gemessenen Spielwerte. Designvorschläge werden erst nach Freigabe zu Projektentscheidungen.

**Auftrag für Codex:** Beginne mit Kapitel 15 (Phase 0). Lies die tatsächlichen Dateien und aktuellen AGENTS.md-Regeln erneut. Arbeite entlang der Gates und ändere keine bestehende Architektur heimlich. Gegenstand dieses Dokuments ist Spezifikation, nicht die Implementierung oder Freigabe eines neuen Features.

# 1 · Repository-Befund und Integrationsgrenzen

\[IST\] Recherchiert wurde `Aalphones/Questoria`, Branch `master`, am 24.12.2026 über die GitHub-Verbindung. Der Zugriff auf Dokumentation und ausgewählte Quelldateien war möglich. Die Projektbeschreibung, der aktuelle Stand und die Übereinstimmung mit dem besprochenen Produkt stützen die Zuordnung. Kein vollständiger Checkout, kein Build, kein Laufzeit- oder Live-Server-Test. Die Referenzen am Ende nennen die gelesenen Pfade und Blob-SHAs; eine einheitliche Commit-ID konnte nicht verifiziert werden. Vor Umsetzung erneut abgleichen.

| **Ist-Befund (Quelle)**                                                                                                                               | **Konsequenz für Runner**                                                                                                                            |
|-------------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------|
| Angular 22.1.x und TypeScript ~6.0.2 in `frontend/package.json`; Standalone, Signals, OnPush laut Konventionen \[R1,R2,R13\]                          | Event-Komponente, bestehendes UI, keine parallele Web-App                                                                                            |
| Babylon.js ist der einzige produktive 3D-Renderer; Three.js war Vergleichsprototyp \[R3\]                                                             | Babylon-Adapter; keine Three.js-Abhängigkeit. Package.json enthält noch keine Babylon-Abhängigkeit: produktive Integration/Version in Phase 0 klären |
| Eventliste; dynamische Zuordnung über `EVENT_COMPONENTS`, `EVENT_CONFIG_GUARDS`, `SCORED_EVENT_TYPES` \[R4,R5\]                                       | Ein Eventtyp, keine Verzweigung im Episodengerüst                                                                                                    |
| Geschützter Content, immutable Releases, `release_id` während Mission fest \[R6,R7\]                                                                  | Alle Chunks, Definitionen und Medien im gebundenen Release; keine öffentlichen Asset-URLs                                                            |
| `EpisodeRun.eventSeed()` und `bindFinish()` mit Slot-Schutz \[R8,R9,R10\]                                                                             | Seed übernehmen; Ergebnis an vorhandenen Abschlussadapter melden, statt neues Routing oder Speichern                                                 |
| `EventOutcome` kennt `story` oder `scored`, `collected`, `rewardIds`, `data`, `answer`; Missionsergebnis aggregiert Mengen \[R9,R11\]                 | Runner zunächst als unbewertetes `story`-Event; neue Sternenformel nicht nötig                                                                       |
| `WorldActions`, Save-Journal und bestehende Vergabe; 262144 UTF-8-Bytes pro Zustand; PHP prüft Zugriff/Revision/Format, nicht Spielregeln \[R12,R14\] | Keine Tick-Speicherung, keine parallelen Konten, keine Behauptung serverseitig geprüfter Scores                                                      |
| Keine Unit-/E2E-Test-Frameworks laut Testing-Konvention \[R13\]                                                                                       | Manuelle reproduzierbare Prüffälle und Build/Lint statt ungebetener Test-Infrastruktur                                                               |
| Probestück /probe und M3-Abnahme derzeit im Projektplan offen \[R15\]                                                                                 | Runner erst nach Abstimmung mit laufender Planung; nicht als Änderung an /probe behandeln                                                            |

\[IST\] `README.md` beschreibt teilweise einen älteren Lernplattform-Stand; AGENTS.md, PROJECT.md und spätere ADRs bestimmen den aktuellen Schnitt: allgemeine Creator-Plattform, Lernen optional. Die Hierarchie lautet Galaxie → Welt → Gebiet → Mission → Event. Content-Schemata und MCP-Autorenwerkzeuge bilden deshalb einen eigenen Arbeitsschritt. Kein Creator darf eigenen ausführbaren Code einschleusen.

\[IST\] ADR-032 nennt im damaligen M0-Szenenvergleich auf Smartphone p95 16,7 ms Babylon gegenüber 33,2 ms Three, Desktop beide 16,8 ms. Diese Zahlen sind **keine Runner-Benchmarks**; Tablet-Messung stand dort aus. Die Entscheidung für Babylon steht dennoch. Ein Laufspiel soll keine Renderer-Diskussion erneut eröffnen, solange ein Profiling keinen belastbaren Grund liefert.

# Teil A · Game Design Document

# 2 · Produktvision und Gameplay-Loops

\[SOLL\] Das Framework trägt actionbasierte Missionen unterschiedlicher Welten. Vorbilder sind genretypische Mechaniken: Flugkampf und Ausrüstungswahl wie bei klassischen Flugrunnern; Spurwechsel, Sprünge, Slides und Nahkampf bei Bodenrunnern; kombinierte Hindernisfolgen aus Endless Runnern; Abzweigungen und Fahrzeugpassagen aus Adventure Runnern. Keine Nachbildung konkreter Spiele, Figuren, Level, Interface-Grafiken oder geschützter Assets.

**Design-Pillars**

- Lesbarkeit vor Detail: Jedes Hindernis kündigt verständlich an, welche Bewegung es erfordert. Klare Silhouette und Kontrast, nicht ausschließlich Farbe.
- Bewegung ohne Leerlauf: automatische Geschwindigkeit, kurze Reaktionsfenster, weiche Kontrolle, Ausweichmöglichkeiten. Die Kamera zeigt kommende Entscheidungen.
- Können vor Zahlen: Fortschritt öffnet Spielstile, ersetzt aber nicht das Timing. Pflichtstrecken bleiben mit ihrer vorgesehenen Startausrüstung lösbar.
- Wechsel von Spannung und Erholung: Sammelphasen, Hindernisfolgen, Kampf, kurze Atempausen, Höhepunkt.
- Creator statt Kopien: Neue Mission entsteht durch gleiche Engine, andere Parameter, Modelle und Chunks.

| **Loop**                          | **Ablauf**                                                                | **Belohnung**                             |
|-----------------------------------|---------------------------------------------------------------------------|-------------------------------------------|
| Action (Sekunden)                 | Lesen → entscheiden → bewegen/angreifen → Feedback → nächste Entscheidung | Überleben, Treffer, Kombos, Sammelobjekte |
| Run (1–3 Minuten für Story-Slice) | Briefing → Countdown → Abschnitte → Ziel/Fehlschlag → Ergebnis            | Ziele, persönliche Run-Wertung            |
| Mission                           | Dialog → Runner → weitere Events → Missionsabschluss                      | vorhandene Erst-/Wiederholpakete          |
| Welt (Tage/Wochen)                | Missionen → Ressourcen → Basis/Inventar → Freigaben → weitere Missionen   | Questoria-Wirtschaft und Fortschritt      |

## 2.1 Umfang nach Priorität

| **MUST – MVP**                                                                                                                                  | **SHOULD – Ausbau**                                                                                                                      | **Nicht im ersten Schnitt**                                                                                                                            |
|-------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------|
| Ground + Flight als zwei vertikale Slices; 3 Lanes; 1 bzw. 3 Höhenzustände; Touch/Tastatur; Chunks; Treffer; Sammeln; feste Ziele; Retry; Pause | Endless (mit Versuchslimit oder explizitem Ausstieg), Nahkampf, Power-ups, Bossphasen, feste Reihenfolge Ground→Flight, Ausrüstungsdaten | Freies Weltfliegen, Multiplayer, globaler Ranglistenbetrieb, automatische Mesh-Generierung, vollständige Physics-Engine, native App, Server-Simulation |

## 2.2 Beispiel einer eigenständigen Quest

**Die Sturmwarte:** Aus einer verfallenen Werkhalle auf einen Damm laufen; unter einem abgesenkten Gitter rutschen; Energiezellen aus optional riskanter Spur sammeln; durch einen Übergangs-Chunk einen Gleiter aktivieren; zwischen Wolkenpfeilern steigen/sinken; Trainingsdrohnen abwehren; am Rettungsportal landen. Danach übernimmt die Event Engine den nächsten Dialog. Für MVP sind Boden und Flug zunächst getrennte Events derselben Mission, erst danach ein nahtloser Wechsel innerhalb eines Runs.

# 3 · Bewegungs- und Eingabesystem

## 3.1 Raum und Koordinaten

\[SOLL\] Simulationsraum: rechtshändig, Y oben, Meter (entspricht Questoria-Regel). X quer, Y Höhe, s ≥ 0 laufende Strecke. Vorwärts entspricht lokal −Z in rechtshändiger Ansicht; konvertiere `(x,y,s)` in Darstellung `(x,y,-(s-playerS))`. Der Core hält absolute Streckenwerte; Babylon hält Kamera und Spieler nahe Ursprung. Kein 3D-Weltmesh als Quelle von Spielregeln. Lanes sind indizierte Sollpositionen: `x = (lane − (laneCount−1)/2) * laneWidth`. Lane 0 ist links. Kollisionskörper folgen interpolierter tatsächlicher Position.

| **Modus**           | **X-Bewegung**                                      | **Y-Bewegung**                                     | **Primäre Aktion**  | **Status** |
|---------------------|-----------------------------------------------------|----------------------------------------------------|---------------------|------------|
| Ground              | diskrete Lanes, weich                               | zeitbegrenzter Sprung, niedriger Collider im Slide | optionaler Nahkampf | MVP A      |
| Flight              | Lanes, weich                                        | diskrete Höhen (bleiben bis zum Wechsel)           | Fernkampf           | MVP B      |
| Mount               | Lanes, eigene Übergangszeiten                       | Sprung/Ducken                                      | Nah- oder Fernkampf | später     |
| Free Flight / Space | kontinuierlicher Korridor mit Geschwindigkeit/Clamp | kontinuierlich                                     | Fernkampf           | später     |

\[SOLL\] Profile sind Strategien, keine Kopien des gesamten Spielkerns. Ein Chunk darf nur Modi verlangen, die im Event konfiguriert sind. Erst Ground und Flight implementieren. Freie Bewegung ist Erweiterung, keine vorab zu bauende generische Physik.

## 3.2 Eingabezuordnung

| **Physische Eingabe**               | **Core Action**    | **Ground**       | **Flight**          |
|-------------------------------------|--------------------|------------------|---------------------|
| Swipe links/rechts, A/D, Pfeile ←/→ | `move_left/right`  | Spur wechseln    | Spur wechseln       |
| Swipe hoch, W, ↑                    | `move_up`          | springen         | eine Stufe steigen  |
| Swipe runter, S, ↓                  | `move_down`        | rutschen         | eine Stufe sinken   |
| Tap auf Attack-Button/Leertaste     | `attack`           | später Nahkampf  | schießen            |
| Tippen auf Ziel (später)            | `attack` + Ziel-ID | –                | visuelles Targeting |
| Knopf Shift / HUD                   | `special`          | Spezialfähigkeit | Spezialfähigkeit    |
| Escape / Pause-Button               | UI pause           | pausieren        | pausieren           |

\[SOLL\] Pointer Events ausschließlich im Spielbereich binden; `touch-action: none` nur dort. Startwerte: 28 CSS-Pixel Mindestwischdistanz, Achsendominanz 1,25, Tap \< 250 ms, Swipe innerhalb 500 ms. Ein Swipe = eine Aktion, eindeutige Klassifikation; keine Doppelaktion beim Loslassen. Pointer capture und `pointercancel`/Blur bereinigen. Key-repeat unterdrücken. Eingaben an den nächsten Tick anheften; Reihenfolge je Tick durch monotonen Eingabezähler. Mehrfachgesten und Hold optional nach Test. UI-Buttons nutzen zugängliche Namen, sichtbaren Fokus, auch ohne Gesten bedienbar.

## 3.3 Bewegungswerte – Ausgangs-Tuning

| **Parameter**               | **Ground**      | **Flight**      |
|-----------------------------|-----------------|-----------------|
| Anzahl Lanes / Breite       | 3 / 2,4 m       | 3 / 3,0 m       |
| Startgeschwindigkeit        | 12 m/s          | 18 m/s          |
| Maximalgeschwindigkeit      | 26 m/s          | 36 m/s          |
| Dauer Lane-Wechsel          | 0,18 s          | 0,22 s          |
| Sprungdauer / Höhe          | 0,78 s / 1,8 m  | –               |
| Slide-Dauer / Collider-Höhe | 0,65 s / 0,65 m | –               |
| Höhe in Metern              | 0               | 1,5 / 4,0 / 6,5 |
| Höhenwechsel                | –               | 0,25 s          |
| Start-HP                    | 3               | 3               |

\[SOLL\] Ein Lane-Wechsel interpoliert monoton (smoothstep) vom Ist-Ort zum Ziel. Ein weiterer Wechsel wird maximal einmal gepuffert, nie durch nicht erreichbare Lanes teleportiert. Sprung als `y = 4*h*t*(1-t)` für normierte Zeit t in \[0,1\]; Collider in normaler Höhe, kein Doppelsprung. Slide beginnt nur am Boden, setzt Höhe tatsächlich herunter; erneute Eingabe verlängert nicht endlos. Seitliche Bewegung bleibt während Sprung und Slide verfügbar. Flight-Mittelhöhe als Start, Höhenwechsel saturieren an Rand. Bewegung und Animation sind getrennt. Input ist auch während visueller Übergänge definiert; keine ungewollte Steuerungssperre.

## 3.4 Kamera und Spielgefühl

Third-Person-Kamera hinter und oberhalb der Figur, vorausschauend entlang s. Kamera folgt X/Y gedämpft, ohne den Gefahrenpfad zu verdecken. Ground mit leicht höherem Blick, Flight mit horizontal sichtbaren Höhenmarken. Kamerakollision ist nicht im MVP; Chunks garantieren Freiraum. Geschwindigkeit vermittelt sich durch vorbeiziehende Geometrie, Animationen, Windpartikel und optionalen variablen FOV. Reduzierte Bewegung deaktiviert Shake, aggressive FOV-Änderung und schnelle nicht essentielle Effekte; Hinderniserkennung bleibt gleich. Kein spielrelevantes Zufallswackeln der Kamera.

# 4 · Strecke, Chunks und Interaktionen

## 4.1 Hindernisse als Regeln

| **Typ**       | **Kollisions-/Interaktionsregel**   | **Reaktion**                     |
|---------------|-------------------------------------|----------------------------------|
| Blocker       | AABB schneidet gesamte belegte Zone | Lane-/Höhenwechsel               |
| Bodenbarriere | niedrige Oberkante                  | springen/ausweichen              |
| Überhang      | freier Raum darunter                | rutschen/ausweichen              |
| Lücke         | fehlender Boden in Bereich          | springen; sichere Alternativlane |
| Destructible  | Trefferpunkte, solid solange aktiv  | zerstören oder umgehen           |
| Hazard        | zeitlich aktiver Trigger, Warnphase | rechtzeitig verlassen            |
| Pickup        | einmaliger Trigger                  | berühren                         |
| Enemy         | Körper + Angriffsprofil             | ausweichen/angreifen             |
| Transition    | definierte Start-/Endzustände       | Moduswechsel später              |

\[SOLL\] Kein niedriges Hindernis, das optisch über dem Spieler schwebt; keine tödliche Dekoration ohne Collider. Dekorationsmesh, Collidervolumen und sichtbare Warnung bleiben konsistent. Jede Entität hat einen eindeutigen Instanzschlüssel aus Chunk-Index und lokaler ID. Mehrere Formen verwenden AABB (Axis-Aligned Bounding Box), zunächst ohne Mesh-Physics. Swept collision prüft die Bewegung zwischen zwei Ticks; dünne Hindernisse dürfen bei Maximaltempo nicht übersprungen werden. Treffer aus einer Quelle maximal einmal pro Auftreten; Pickup sofort consumed, auch wenn mehrere Collider überlappen.

## 4.2 Chunk-System

\[SOLL\] Chunks sind handgefertigte modulare Streckenabschnitte mit parametrisierbaren Spawns. Keine beliebig zufällig verteilten Hindernisse. Länge z. B. 40–120 m; lokales s beginnt bei 0. Anker für Boden, Dekoration und Lichtumgebung; zugelassene Modi, Schwierigkeitsbereich, Ein-/Ausgangszustände, Gewicht und Tags. Chunk-Kategorien: Einführung, Obstacle, Collection, Combat, Precision, Recovery, Transition, Branch, Boss, Finish. MVP nur Introduction/Obstacle/Collection/Recovery/Finish, danach Combat.

**Generierung**

1.  Start mit deterministischem Seed aus `EpisodeRun.eventSeed()`. Eigene Substreams für Track, Gegner, kosmetische Effekte, damit Partikel nichts am Pfad ändern.
2.  Filtere nach Modus, Schwierigkeit, Übergangsvertrag, verbleibender Strecke und bereits gezählten Tags. Wähle aus stabil nach ID sortierten Kandidaten gewichtet.
3.  Prüfe dynamische Erreichbarkeit mit aktuellem Geschwindigkeitsplan und möglichen Eintrittszuständen. Simuliere erlaubte Aktionen für die diskreten Zustände (inkl. Lane-Transition, Sprung/Slide-Phase bzw. Höhe). Mindestens eine Route bleibt ohne Schaden und ohne optionales Power-up erreichbar. Gib am Ausgang eine nichtleere Zustandsmenge aus.
4.  Prüfe Anschluss an nächsten Chunk und Abstand seit letzter Gefahr. Ist das Budget erreicht oder kein Kandidat gültig, nutze einen geprüften Recovery-Chunk. Maximal z. B. 8 Kandidaten pro Auswahl; kein unendlicher Retry. Falls auch Recovery ungültig ist, Content-Fehler statt unfairer Mission.
5.  Lade/gebe Laufzeitobjekte nur in einem rollenden Fenster frei. Halte mindestens die sichtbare und zusätzlich erforderliche Reaktionsstrecke vor. Vorschlag 3 Chunks voraus, 1 zurück, abhängig von Längen/Sicht.

**Fairness-Kriterien:** Mindestreaktionszeit 0,8 s als Tuning-Start (bei 36 m/s also mindestens 28,8 m sichtbarer Vorlauf). Auch Übergänge über Chunkgrenzen, bewegte Gefahren, Sprung-Landefenster und unvermeidbare Kombinationen prüfen. Für MVP nur statische Hazard-Geometrie; bewegte Gegner erst mit zeitabhängigen Pfaden zulassen. Autor darf Herausforderung erhöhen, aber keinen Pflichtweg durch Zufall tödlich machen. Ein unbekanntes Bewegungsprofil ist nicht validierbar und darf nicht veröffentlicht werden.

## 4.3 Spannungssteuerung (Difficulty Director)

\[SOLL\] Deterministischer Intensitätsverlauf entlang s oder Zeit; Schwierigkeit aus Content und aktivem Schwierigkeitskontext. Steigende Geschwindigkeit, Anzahl Hindernisse, Musterkomplexität und Gegnerdichte separat. Drei einfache Bänder 0–0,3 ruhig, 0,3–0,7 normal, 0,7–1 intensiv. Nach intensiver Sequenz Recovery erzwingen. Erholungssegmente geben Gelegenheit zum Lernen, nicht zwingend Heilung. Keine unangekündigte Änderung der Sprungphysik während eines Runs. Leistungsprofil des Geräts darf Schwierigkeit nicht verändern.

Beispiel einer 600-m-Story-Strecke: 0–60 Einführung; 60–180 Muster; 180–230 Sammlung; 230–370 dichtere Muster; 370–430 Erholung; 430–540 Höhepunkt; 540–600 Auslauf. Bei Zielposition endet die Simulation eindeutig. Optionale Seitenrouten mit mehr Punkten kommen erst nach validierter Hauptstrecke.

# 5 · Kampf, Schaden und Fähigkeiten

\[SOLL\] Combat ist optional und ruft bei deaktiviertem Modus kein Gegnerverhalten auf. Ground kann Treffer durch gezielte Attacke oder passende Aktion interpretieren; Flight MVP feuert forward, mit begrenzter Reichweite auf dieselbe Lane/Höhe. Kein exaktes Target-Tapping im MVP; optional später mit eindeutiger Ziel-ID und Hit-Test im Renderer (Core überprüft Reichweite, Sicht und Gültigkeit). Ein Ziel muss weder per Grafik-Frame noch per Tap beliebig Schaden nehmen.

| **Mechanik**  | **Vertrag / Tuning**                                                                                                                |
|---------------|-------------------------------------------------------------------------------------------------------------------------------------|
| Health        | 3 HP, Schaden ganzzahlig ≥ 0; bei 0 genau ein terminaler Fehlschlag                                                                 |
| Treffer       | 0,9 s Invulnerability nach HP-Verlust; Schild absorbiert vorher; sichtbar durch nicht blinkabhängiges Feedback                      |
| Projektil     | z\. B. 55 m/s relativ zum Streckenraum, Lebensdauer 1,2 s; swept collision, erste gültige Berührung gewinnt                         |
| Angriff       | Cooldown 0,33 s, fester Simulations-Tick; Zielwahl stabil nach Abstand/ID; kein Ressourcenabzug bei illegalem Angriff               |
| Gegner        | statisch, später Lane-Wechsel, Warnphase, Angriffsphase, Recovery; spawn/death genau einmal                                         |
| Zerstörung    | Bei HP ≤ 0 Collider deaktivieren, `enemy_defeated` bzw. `obstacle_destroyed` ausgeben                                               |
| Boss (Ausbau) | Phasen mit Schwellwert, klarer Telegraphie, sicheren Zonen, begrenztem Angriffsfenster; unabhängige Phase statt Spezialfall im Core |

Schadensreihenfolge: erzeuge Kontakte, ordne nach normalisierter Kollisionszeit, bei Gleichstand Schadensereignisse vor Sammeln und stabil nach ID. Schild/Invulnerability prüfen. Terminaler Fehlschlag hat beim selben Tick Vorrang vor Finish. Ein zerstörter Gegner kann nach seinem Todeszeitpunkt nicht erneut treffen. Konfiguriere dies einheitlich, nicht je Modell. Partikel/Animation sind rein visuell.

## 5.1 Power-ups und Ausrüstung

\[SOLL\] Power-ups sind Run-lokal: Schild (1 Treffer), Magnet (Radius 3 m / 5 s), Boost (z. B. +20 % Speed / 3 s, nur für geprüfte Chunks), Regeneration (1 HP bis Cap), Zeitlupe (später, deterministisch), Punktemultiplikator (2× / 5 s). Effekt-Timer in Simulations-Ticks, nicht `Date.now()`. Gleicher Effekt erneuert Dauer, stapelt nicht den Faktor. Unterschiedliche Effekte interagieren über explizite Modifikator-Regeln; harte Caps bleiben erhalten. Spawn und Nutzungsende zeigen verständliche HUD-Rückmeldung.

Ausrüstungsprofile später: Robust (HP/Schild), Agil (kürzerer Wechsel), Fernkampf (Reichweite/Cooldown), Sammler (Magnetradius). Charakter/Fluggerät hat stabile Definition und visuelles Rig, keine Marvel-Rüstung. Dauerhafte Auswahl und Freischaltung über existierende Welt-IDs und Inventar, nicht `localStorage`-Nebenökonomie. \[OFFEN\] Welche bestehenden Katalog- oder Equipment-Daten verwendet werden dürfen; kein neues Attributsystem ohne Freigabe. Für MVP ist das Loadout fest im Content. Werte werden beim Start eingefroren und verändern sich im laufenden Run nur durch definierte Effekte.

# 6 · Modi, Ziele und Ergebnis

| **Modus**               | **Erfolgsbedingung**                                                                    | **Einführung**                              |
|-------------------------|-----------------------------------------------------------------------------------------|---------------------------------------------|
| Story / Distance        | Enddistanz + interne Pflichtziele                                                       | MVP                                         |
| Collection              | Zielmenge + Strecke                                                                     | MVP                                         |
| Elimination             | Gegnerzahl + Strecke                                                                    | MVP B                                       |
| Time Trial              | Finish bis Zeitgrenze                                                                   | Ausbau                                      |
| Survival                | Tick-Dauer überleben                                                                    | Ausbau                                      |
| Endless                 | gewünschtes Ende, z. B. Game Over oder freiwilliger Abschluss, Setzung durch Definition | Ausbau, getrennte Missionsemantik festlegen |
| Pursuit/Escape          | Verfolger-/Zielabstand im Korridor                                                      | Ausbau                                      |
| Boss Rush / Zen / Daily | phasenbasierte Ziele; entspannter Modus; datierte Seed-Definition                       | später                                      |

\[SOLL\] Run-interne Ziele sind UND-verknüpft, Ergebnis getrennt von Episodenabschluss. Score rein zur Rückmeldung: `floor(distance_m) + 10 * pickupCount + 50 * enemyCount + 20 * destroyedCount`; Combo/Multiplikator später wirken nur auf definierte Teilpunkte. Keine Währung aus Score automatisch ableiten. Distanz, HP, Zielstatus und Score im HUD; keine unnötigen Anzeigen. Ziel erfüllt und Finish → Success; HP=0 oder Finish mit unerfülltem Ziel → Failure; freiwilliges Verlassen → Aborted. Laden/Rendererfehler sind technische Fehler, kein Spielerfehlschlag.

**Retry-Vertrag:** Bei Failure keine Event-Fertigmeldung, kein automatisches Weiterspringen in der Episode, keine Belohnung. Wiederholen innerhalb desselben Events startet den lokalen Run mit demselben Event-Seed, leerem Zustand und neuer Attempt-ID. Erst erfolgreicher Abschluss meldet genau ein `EventOutcome`. Missionsabbruch über vorhandenen Plattformweg; Quittung/Reward bleiben aus. MVP-Event ist `story`, nicht `scored`, also beeinflusst es nicht fälschlich Quiz-Sterne. Interne Fehlversuche werden im MVP nur im Lauf-HUD gezeigt; keine fiktiven `scored`-Retries. Bei einer reinen Story-Mission ist die Erfolgslogik zu bestätigen (bestehende Sternenformel beibehalten).

**Onboarding:** erste sichere Spurwechsel-Sequenz; dann ein Hindernis mit Sprung, Recovery, Überhang. Tooltip/HUD nur bei Bedarf. Flug erhebt zuerst Seitwärtsbewegung, dann Höhe, dann Angriff; keine gleichzeitig beim ersten Einsatz. Jede Aktion per Touch und Tastatur vorführen oder als Textsymbol nennen. Pause/Retry immer erreichbar. Hoch- und Querformat ohne Zwang zur OS-Rotation, Geräteprüfung; bei zu kleiner Fläche benutzerfreundlicher Hinweis.

# Teil B · Software Architecture Document

# 7 · Bausteine und Abhängigkeiten

\[SOLL\] Die Event-Komponente ist die einzige Questoria-UI-Eingangsstelle. Sie bindet plattformspezifische Dienste. Core hat weder `window`, DOM, HTTP, Angular noch Babylon-Imports. Runtime übersetzt Zeit, Eingaben, Rendering und Audio; Adapter kapseln externe Protokolle. Abhängigkeit zeigt nach innen, Core kennt nur Daten und definierte Schnittstellen.

| **Schicht**                              | **Verantwortung**                                                               | **Darf kennen**                           |
|------------------------------------------|---------------------------------------------------------------------------------|-------------------------------------------|
| Questoria Episode / Event Engine \[IST\] | lädt Event-Typ + Config, stellt Context und Seed, verwaltet Fortgang            | Track-unabhängiger Eventvertrag           |
| Runner Event Host \[SOLL\]               | Validierung, Start, Pause, Retry, UI, Abschlussadapter                          | EpisodeRun, ContentService, Core, Runtime |
| Runner Runtime \[SOLL\]                  | rAF, Pointer/Keyboard, Renderer, Asset-Lifecycle, Audio, HUD-Snapshot, Metriken | Core-Verträge, Babylon-Adapter            |
| Runner Core \[SOLL\]                     | Tick, Bewegung, Chunks, Collision, Combat, Missionsziele, Events/Result         | reine Daten, PRNG, Regeln/Strategien      |
| bestehende Plattform \[IST\]             | MissionResult, WorldActions, Journal, Rewards, Releases                         | nur EventOutcome, keine Frame-Zustände    |

Datenweg: Content/MCP → immutable Release → ContentService → validierte RunnerConfig → Core → Snapshot + Domain-Events → Babylon/HUD; terminaler Erfolg → bindFinish → EpisodeRun → MissionResult → WorldActions/Journaling → bestehende Vergabe. Kein Rückkanal von Rendering in die Spiellogik außer abstrahierten Eingabekommandos.

## 7.1 Vorgeschlagene Dateistruktur

    frontend/src/app/features/events/runner/
      runner.ts / runner.html / runner.scss      # Event Host, OnPush
      runner.types.ts                            # Content + Guard/Decoder
      core/
        runner-core.ts                           # Orchestrierung, Tick
        runner-state.ts / runner-events.ts        # Zustände, Domain-Events
        movement.ts / ground-movement.ts / flight-movement.ts
        track.ts / chunk-validator.ts / difficulty.ts
        collision.ts / combat.ts / abilities.ts / objectives.ts
      runtime/
        runner-runtime.ts / runner-input.ts
        runner-renderer.ts / babylon-renderer.ts
        runner-assets.ts / runner-audio.ts / performance.ts
      hud/                                       # nur wenn als Subkomponente nötig

\[OFFEN\] Ordner/Imports nach Sichtung vorhandener produktiver Babylon-Integration wählen. Falls die Plattform bereits gemeinsame Engine-/Asset-Dienste hat, wiederverwenden statt duplizieren. `features/probe/` bleibt unangetastet. Core nur dann in gemeinsames Modul verschieben, wenn ein zweites Feature ihn tatsächlich nutzt. Keine Barrel-Dateien, kein `any`, keine Non-null Assertions, explizite Typen und Rückgaben. Angular-Komponenten mit getrennten Dateien, OnPush, Signals, ohne manuelle `.subscribe()`; Projektkonventionen haben Vorrang. Neue Abhängigkeit erst nach Prüfung tatsächlicher Lockfile-Version und Build-/Bundle-Auswirkung.

## 7.2 Laufzustände und Besitz

| **Zustand** | **Erlaubter Übergang**                        | **Wirkung**                                        |
|-------------|-----------------------------------------------|----------------------------------------------------|
| loading     | ready / error / disposed                      | Config/Assets prüfen, AbortController              |
| ready       | countdown / disposed                          | Overlay, Input noch aus                            |
| countdown   | running / paused / disposed                   | lokale Startanimation, keine Sim-Zeit              |
| running     | paused / success / failure / error / disposed | Tick, Renderer, HUD, Events                        |
| paused      | running / countdown / disposed                | kein Tick/Timer; Eingaben löschen                  |
| failure     | ready / disposed                              | Retry oder Plattform-Abbruch, keine Finish-Meldung |
| success     | completing / disposed                         | terminales Ergebnis unveränderlich                 |
| completing  | disposed / error                              | einmal bindFinish; keine eigene Reward-Buchung     |
| error       | ready (explizit) / disposed                   | Fehler mit Abhilfe; nicht als Erfolg markieren     |
| disposed    | –                                             | Terminal, Idempotenz                               |

Der Core besitzt mutable Run-Daten intern, gibt readonly Snapshots heraus. Der Host besitzt Ressourcen/Abort und die aktuelle Attempt-ID. Ein Retry erstellt neuen Core und leert Input/Events, darf sichere unveränderte Assets wiederverwenden. Ereignisse alter Attempts werden verworfen. `DestroyRef` stoppt rAF, Input, Timer, Loader, Geräuschquellen, Renderer/Scene und pooled Objekte. Async-Aufgaben prüfen Controller/Attempt-ID vor Anwendung. Bei Sichtbarkeitswechsel oder Fokusverlust automatisch pausieren und nur bewusst fortsetzen. WebGL-Kontextverlust → Pause/Fehler; Wiederaufbau aus gültigem State oder Neustart ohne Belohnung.

# 8 · TypeScript-Verträge (Entwurf)

\[SOLL\] Die folgenden Typen sind ein zusammenhängender Vorschlag für die erste Implementierung, keine aus dem Repo kopierten Klassen. IDs sind release-lokal stabile Strings; Content nutzt snake_case, Simulation camelCase. Positive/endliche Werte, Integer und Budgetgrenzen müssen zur Laufzeit zusätzlich geprüft werden. TypeScript allein validiert kein Creator-JSON.

## 8.1 Content-Vertrag

    type Id = string;
    type Mode = 'ground' | 'flight';
    type Vec3 = Readonly<{ x: number; y: number; s: number }>;
    type Bounds = Readonly<{ width: number; height: number; depth: number }>;
    interface CommonMovement {
      readonly lanes: number;
      readonly lane_width_m: number;
      readonly lane_change_s: number;
      readonly base_speed_mps: number;
      readonly max_speed_mps: number;
    }
    type MovementDef = CommonMovement & (
      | { readonly type: 'ground'; readonly jump_s: number;
          readonly jump_height_m: number; readonly slide_s: number;
          readonly slide_height_m: number }
      | { readonly type: 'flight'; readonly altitude_levels_m: readonly number[];
          readonly altitude_change_s: number }
    );
    type GoalDef =
      | { readonly type: 'collect'; readonly id: Id; readonly amount: number }
      | { readonly type: 'defeat'; readonly amount: number };
    interface RunnerConfig {
      readonly runner_version: 1;
      readonly movement: MovementDef;
      readonly distance_m: number;
      readonly chunks: readonly ChunkDef[];
      readonly start_chunk_id: Id;
      readonly recovery_chunk_id: Id;
      readonly finish_chunk_id: Id;
      readonly player: PlayerDef;
      readonly combat: CombatDef;
      readonly objectives: readonly GoalDef[];
      readonly assets: Readonly<Record<Id, Id>>; // logical key -> asset ID
    }
    interface PlayerDef {
      readonly model: Id;
      readonly bounds: Bounds;
      readonly health: number;
    }
    type CombatDef = { readonly type: 'none' } | {
      readonly type: 'ranged'; readonly cooldown_s: number;
      readonly projectile_speed_mps: number;
      readonly projectile_lifetime_s: number;
      readonly damage: number;
    };
    type ChunkKind = 'intro' | 'obstacle' | 'collection' |
      'recovery' | 'combat' | 'finish';
    interface ChunkDef {
      readonly id: Id;
      readonly kind: ChunkKind;
      readonly mode: Mode;
      readonly length_m: number;
      readonly intensity: readonly [number, number];
      readonly weight: number;
      readonly scenery?: Id;
      readonly spawns: readonly SpawnDef[];
    }
    interface SpawnBase {
      readonly id: Id;
      readonly lane: number;
      readonly s_m: number;
      readonly y_m: number; // bottom of shape
      readonly bounds: Bounds;
      readonly model?: Id;
    }
    type SpawnDef = SpawnBase & (
      | { readonly kind: 'blocker' | 'hazard'; readonly damage: number }
      | { readonly kind: 'gap'; readonly damage: number }
      | { readonly kind: 'pickup'; readonly collect_id: Id;
          readonly amount: number }
      | { readonly kind: 'enemy' | 'destructible'; readonly health: number;
          readonly damage: number }
    );

Für MVP ist pro Event genau ein Modus erlaubt. Für den nahtlosen Wechsel ist `runner_version: 2` oder eine kompatible Schema-Erweiterung mit mehreren Profilen, transition metadata und Entry/Exit-Vertrag erforderlich; nicht heimlich `movement` in Array ändern. Ziel- und Chunk-Katalog bleiben bewusst klein. Neben Definitionen gibt es berechnete Spawn- und Exit-Zustände, die nicht als beliebige Skripte im Content stehen. Asset-Rollen und IDs müssen an bestehenden Release-Validator angepasst werden (Phase 0/1).

## 8.2 Simulations- und Laufzeitvertrag

    type Action = 'move_left' | 'move_right' | 'move_up' |
      'move_down' | 'attack' | 'special';
    interface RunnerCommand {
      readonly tick: number;
      readonly seq: number;
      readonly action: Action;
      readonly targetId?: Id;
    }
    interface PlayerState {
      readonly pos: Vec3;
      readonly lane: number; // target lane
      readonly health: number;
      readonly motion: 'idle' | 'jump' | 'slide' | 'changing';
      readonly altitudeIndex?: number;
    }
    interface EntityView {
      readonly id: Id;
      readonly kind: SpawnDef['kind'] | 'projectile';
      readonly pos: Vec3;
      readonly model?: Id;
      readonly active: boolean;
    }
    interface RunnerSnapshot {
      readonly tick: number;
      readonly player: PlayerState;
      readonly distanceM: number;
      readonly speedMps: number;
      readonly score: number;
      readonly collected: Readonly<Record<Id, number>>;
      readonly entities: readonly EntityView[];
      readonly status: 'running' | 'success' | 'failure';
    }
    interface RunResult {
      readonly attemptId: Id;
      readonly status: 'success' | 'failure' | 'aborted';
      readonly distanceM: number;
      readonly elapsedTicks: number;
      readonly score: number;
      readonly collected: Readonly<Record<Id, number>>;
      readonly defeated: number;
      readonly destroyed: number;
      readonly objectivesMet: boolean;
      readonly reason?: 'health' | 'goal' | 'abort';
    }
    interface TickResult {
      readonly snapshot: RunnerSnapshot;
      readonly events: readonly RunnerEvent[];
      readonly result?: RunResult;
    }
    interface RunnerCore {
      // Exactly one fixed 1/60s step; no real-time reads.
      step(commands: readonly RunnerCommand[]): TickResult;
      snapshot(): RunnerSnapshot;
      abort(): RunResult;
    }
    interface CoreOptions {
      readonly config: RunnerConfig;
      readonly eventSeed: number;
      readonly attemptId: Id;
    }
    interface RunnerRenderer {
      // Implementation owns scene; no game-rule decisions.
      prepare(signal: AbortSignal): Promise<void>;
      render(previous: RunnerSnapshot, current: RunnerSnapshot,
             alpha: number): void;
      resize(width: number, height: number, scale: number): void;
      dispose(): void;
    }

Core factory erstellt aus validierter Konfiguration und Seed einen neuen Zustand. Ein Snapshot ist logisch readonly, aber die Implementierung darf gepoolte interne Renderdaten verwenden, solange keine nachträgliche Mutation einen bereits konsumierten Snapshot verändert. Kein Deep Clone aller Entitäten pro Frame. Entitäten sind prädiktiv im Simulationsfenster; für FPS-Messung dürfen sie nicht künstlich verschwinden. Optional renderer-spezifische Resource-Handles bleiben im Adapter.

## 8.3 Bewegungs- und Track-Ports

    interface MovementState {
      readonly position: Vec3;
      readonly bounds: Bounds;
      readonly lane: number;
      readonly altitudeIndex?: number;
      readonly motionTicks: number;
    }
    interface MovementSystem {
      initial(): MovementState;
      advance(state: MovementState,
              actions: readonly RunnerCommand[]): MovementState;
    }
    interface ReachableState {
      readonly lane: number;
      readonly altitudeIndex?: number;
      readonly motion: PlayerState['motion'];
      readonly remainingTicks: number;
      readonly x: number;
      readonly y: number;
      readonly targetX: number;
      readonly targetY: number;
    }
    interface ChunkInstance {
      readonly instanceId: Id;
      readonly definitionId: Id;
      readonly startS: number;
      readonly endS: number;
    }
    interface ChunkValidation {
      readonly ok: boolean;
      readonly exitStates: readonly ReachableState[];
      readonly reason?: string;
    }
    interface TrackSystem {
      ensureAhead(playerS: number): readonly ChunkInstance[];
      retireBehind(playerS: number): readonly Id[];
    }

Implementation des Reachability-Validators benutzt tatsächliche Bewegungsstrategie und Kollisionsregeln, inklusive Zielpositionen, verbleibender Dauer, Collider und Tempo. Obiger State ist Minimal-Entwurf: bei zusätzlichen gepufferten Aktionen/Phase müssen diese berücksichtigt werden. Quantisierung darf nicht behaupten, einen Pfad gefunden zu haben, der sich real nicht abspielen lässt. Ein einfacher konservativer Validator für statische MVP-Muster ist ausreichend, solange ein gefundener Pfad mit echten Regeln nachvollziehbar spielbar ist. Recovery-Chunk ohne Gefahren ist der sichere Fallback. Für jedes endliche Beispiel muss Finish in die verbleibende Distanz exakt passen; keine willkürliche Abschneidung eines Hindernisses am Ziel.

# 9 · Event-System und feste Simulationsreihenfolge

\[SOLL\] Domain-Events sind typisierte Fakten aus der Simulation, nicht Angular-Outputs. Jeder trägt Tick und monotonen Sequenzindex innerhalb des Ticks. Keine Pub/Sub-Nebenwirkungen, die rekursiv die Simulation mutieren. Systeme schreiben Änderungen in deterministischer Reihenfolge; Combat/Objective/Score verarbeiten definierte Ereignisse desselben Ticks; Runtime konsumiert danach. Ereignisse sind flüchtig, nicht vollständig im Spielstand gespeichert.

    type RunnerEventBody =
      | { readonly type: 'chunk_entered'; readonly id: Id }
      | { readonly type: 'pickup_collected'; readonly entityId: Id;
          readonly collectId: Id; readonly amount: number }
      | { readonly type: 'damage_taken'; readonly sourceId: Id;
          readonly amount: number; readonly health: number }
      | { readonly type: 'enemy_defeated'; readonly entityId: Id }
      | { readonly type: 'obstacle_destroyed'; readonly entityId: Id }
      | { readonly type: 'attack_fired'; readonly projectileId: Id }
      | { readonly type: 'goal_met'; readonly goalIndex: number }
      | { readonly type: 'run_ended'; readonly result: RunResult };
    type RunnerEvent = RunnerEventBody & {
      readonly tick: number;
      readonly seq: number;
    };

| **Konsument** | **Beispiele**               | **Darf verändern**                       |
|---------------|-----------------------------|------------------------------------------|
| Score/Goals   | pickup, defeat, destruction | eigene Core-Accumulatoren im Tick        |
| HUD           | damage, goal, snapshot      | Anzeige, nicht HP                        |
| Babylon       | attack, damage, death       | Effekte, Darstellung, Animation          |
| Audio         | pickup, hit, attack         | Audioquellen, nie Ergebnis               |
| Event Host    | `run_ended`                 | Run-State UI, einmalige Abschlussmeldung |

## 9.1 Game Loop

\[SOLL\] 60 Hz fixer Simulationsschritt (16,667 ms), Frame-Rendering variabel. `requestAnimationFrame` liefert monotone Zeit. Simulation step maximal fünfmal je Frame als Startlimit. Delta auf 100 ms deckeln; bei langem Aussetzer \> 250 ms pausieren und Resume anzeigen, nicht heimlich durch Hindernis teleportieren. Bei dauerhafter Überlast Restzeit nicht endlos akkumulieren: markiere Performance-Degradation, reduziere Renderqualität; bei anhaltender Unspielbarkeit Pause/Fehler. Keine schnellere Spiellogik durch 120-Hz-Display. Simulationzeit ist Tickzahl, nicht Wall Clock. Pausen zählen nicht zur Runner-Zeit; bestehende Missionszeit nach ADR-035 hat eigene Semantik (siehe §11).

    onFrame(now):
      if host not RUNNING: render static UI; return
      delta = now - previousTime; update previousTime
      if exceptional gap: pause; return
      accumulator += min(delta, 100ms)
      while accumulator >= fixedDt and steps < 5:
        commands = drain commands for next tick (stable seq)
        previous = current
        current, events, result = core.step(commands)
        present events once; accumulator -= fixedDt
        if result: freeze; handle terminal transition; break
      if overloaded: record lag; discard excess whole-step debt
      renderer.render(previous,current,clamp(accumulator/fixedDt))
      update Angular HUD at 10Hz or immediately on critical event

Simulations-Tick-Reihenfolge: (1) Input und Cooldowns; (2) Difficulty/Speed und Track-Fenster; (3) Bewegung und Spawn; (4) Gegner/Projektile update; (5) Swept Contacts; (6) Schadens-/Pickup-Auflösung nach Kontaktzeit; (7) Score/Ziel/Terminalzustand; (8) Snapshot/Events; (9) Retirement nicht mehr relevanter Entitäten. Keine zufällige Reihenfolge aus Map-Iteration, falls Inserierung rendererabhängig ist. Kein `Math.random()` für Spielregeln. Wiederholung desselben Seeds plus tickgleicher Commands und Konfiguration ergibt denselben Run in derselben Engine-Version; plattformübergreifende bitgenaue Deterministik wird nicht versprochen.

# 10 · Game Definitions und Content-Autorenschaft

\[SOLL\] Eine Game Definition ist zuerst `runner`-Event-Konfiguration, keine neue top-level Weltentität. Der bestehende Event Loader löst Inline- und referenzierte Varianten bereits auf. Ground und Flight werden nicht als zwei separate Eventtypen registriert. Content definiert Regeln und Modelle, keine frei ausführbaren Funktionen. Wiederverwendung ganzer Definitionen oder Chunk-Bibliotheken über Release-Referenzen ist spätere Schema-Erweiterung, wenn tatsächliche Wiederholung den Bedarf zeigt.

## 10.1 Beispiel: Ground Event mit validierbarer fester Enddistanz

Das JSON zeigt eine vollständige minimale Runner-Konfiguration für den vorgeschlagenen Typ; die IDs sind fiktiv und müssen im Release existieren. 180 m = Intro 40 + zwei 50-m-Body-Chunks + Finish 40. Recovery hat 50 m, Body-Auswahl erfolgt aus geeigneten 50-m-Chunks; der Generator reserviert Finish. Nur optionale Pickups, deshalb ist mit jeder zulässigen Auswahl das Ziel erreichbar. Für Pflichtmengen reserviert der Generator danach garantierte Sammel-Chunks (nicht bloße Zufallsschätzung).

    {
      "type": "runner",
      "config": {
        "runner_version": 1,
        "movement": {
          "type": "ground", "lanes": 3, "lane_width_m": 2.4,
          "lane_change_s": 0.18, "base_speed_mps": 12,
          "max_speed_mps": 26, "jump_s": 0.78,
          "jump_height_m": 1.8, "slide_s": 0.65,
          "slide_height_m": 0.65
        },
        "distance_m": 180,
        "player": { "model": "hero", "health": 3,
          "bounds": {"width": 0.7, "height": 1.7, "depth": 0.6} },
        "combat": {"type": "none"},
        "objectives": [],
        "assets": {"hero": "hero_model", "crate": "crate_model",
          "cell": "cell_model"},
        "start_chunk_id": "intro", "recovery_chunk_id": "calm",
        "finish_chunk_id": "finish",
        "chunks": [
          {"id":"intro", "kind":"intro", "mode":"ground",
           "length_m":40, "intensity":[0,1], "weight":1,
           "spawns":[]},
          {"id":"barriers", "kind":"obstacle", "mode":"ground",
           "length_m":50, "intensity":[0,1], "weight":2,
           "spawns":[
             {"id":"crate", "kind":"blocker", "lane":1,
              "s_m":20, "y_m":0, "damage":1, "model":"crate",
              "bounds":{"width":1.8,"height":0.8,"depth":1}},
             {"id":"cell", "kind":"pickup", "lane":0,
              "s_m":32, "y_m":0.6, "collect_id":"energy_cell",
              "amount":1, "model":"cell",
              "bounds":{"width":0.8,"height":0.8,"depth":0.8}}
           ]},
          {"id":"calm", "kind":"recovery", "mode":"ground",
           "length_m":50, "intensity":[0,1], "weight":1,
           "spawns":[]},
          {"id":"finish", "kind":"finish", "mode":"ground",
           "length_m":40, "intensity":[0,1], "weight":1,
           "spawns":[]}
        ]
      }
    }

**Flight-Variante:** dieselbe Form, `movement` ersetzt durch Flight-Profil `{type:'flight', lanes:3, lane_width_m:3, lane_change_s:0.22, base_speed_mps:18, max_speed_mps:36, altitude_levels_m:[1.5,4,6.5], altitude_change_s:0.25}`; `combat` ist `ranged`, cooldown_s 0.33, projectile_speed_mps 55, projectile_lifetime_s 1.2, damage 1; passende Flight-Chunks mit gegnerischen Spawn-Volumen in Höhe 4. Keine Ground-Chunks wiederverwenden, wenn ihr Profil unpassend ist. Parser soll einen falschen `mode` melden, nicht stillschweigend beliebige Werte akzeptieren.

## 10.2 Schema/Release-Validierung

| **Prüfung**       | **Vorgeschlagene Regel / Reaktion**                                                                                                                  |
|-------------------|------------------------------------------------------------------------------------------------------------------------------------------------------|
| Format            | `runner_version = 1`, keine unbekannten Discriminators, Pflichtfelder, Zusatzfelder gemäß Schema ausdrücklich zulassen/ablehnen                      |
| IDs/Assets        | eindeutige lokale IDs; Referenzen existieren, erlaubte Asset-Rolle und Release; keine beliebigen URLs/Pfade                                          |
| Zahlen            | endlich, sichere Integer für Menge/HP/Lane, positive Meter/Sekunden; sortierte verschiedene Höhen                                                    |
| Limits            | MVP 3 Lanes (später 1–5); 1–3 Höhen; ≤ 64 Chunks / ≤ 64 Spawns je Chunk / ≤ 256 gleichzeitig aktive Sim-Entitäten; Payload ≤ 64 KiB als erste Grenze |
| Geometrie         | s innerhalb Chunk inkl. Collider-Ausdehnung; Lane-Index und Höhe gültig, Maße \> 0 und innerhalb Korridor; sichere Start-/Endzone                    |
| Modi              | keine Enemy-Spawn-Pflicht bei Combat none; keine Transition im v1; kein Gap im Flight; Start/Recovery/Finish existieren und Kategorie passt          |
| Zahlenbeziehungen | max_speed ≥ base_speed; Übergangsdauer und Warnabstand plausibel; Finish-Reservierung, exakte Distanz erreichbar                                     |
| Pflichtziele      | erreichbare Anzahl Pickups/Gegner mit garantierter Route; gesperrte/fehlende IDs oder nicht garantierter Pool werden abgelehnt                       |
| Migration         | nur Runner-Version hinzufügen, bestehende Welten ohne Event unverändert; Mindest-Engine-Version entsprechend Release-Vertrag prüfen                  |

Validierung geschieht an zwei Stellen: Autoren-/Release-Vollprüfung für Schema, Referenzen und zulässige Grenzen (MCP-Katalog, JSON-Schema), Client-Guard für vollständig aufgelöste Konfiguration vor Start; konservative Reachability-Prüfung beim Chunk-Zusammenbau im Client. Backend darf Formate/Content validieren, aber simuliert keinen Run. Strukturierte Fehlermeldung mit Pfad, Code und Abhilfe (z. B. `runner_invalid_lane`, `runner_unreachable_chunk`, `runner_missing_asset`). \[OFFEN\] Exakte Backend-Validierungs-Hooks und Rollen für GLB/Animation/Texture in Phase 0 prüfen; falls diese nicht vorhanden sind, sauberer Content-Infrastruktur-Ausbau mit Freigabe, ohne Gameplay-Endpunkt. Schwere Reachability-Prüfung nicht ungeplant als PHP-Spielregel duplizieren; Autorenprüfung kann konservative Content-Regeln plus Nachweis aus vorhandener Browser-Engine verwenden, sofern Projektkonvention das zulässt.

# 11 · Questoria-Integration und persistenter Fortschritt

## 11.1 Konkrete Integrationspunkte

\[IST\] `frontend/src/app/features/episode/event-type-map.ts` registriert lazy Component-Loader und Config-Guards; `content.types.ts` hat geschlossenen `EVENT_TYPES`-Vertrag. `pokemon-catch.ts` ist Beispiel für `config = input.required<...>()`, `context = input.required<EventContext>()`, `run.bindFinish()` und `run.eventSeed()`; neu hinzugefügter Runner nutzt das Muster, nicht seine konkreten Mechaniken.

\[SOLL\] Nach funktionsfähigem Component-Slice: `runner` an `EVENT_TYPES` sowie `EVENT_COMPONENTS` und `EVENT_CONFIG_GUARDS` ergänzen. Nicht an `SCORED_EVENT_TYPES`, solange `story`-Vertrag gilt. Angular-Host bindet `config`, `context`, `EpisodeRun`, `ContentService`; keine Typverzweigung in `episode.html` oder `episode.ts`. Prüfe, wie bestehende Slot-/Component-Lebensdauer gehandhabt wird, statt diese neu zu erfinden. `data/_authoring/JSON_SCHEMA_REFERENCE.md` § 5.0, passende Schemata, Autorenbeispiele und MCP-Katalog-/Validierungsschicht im selben Änderungszug anpassen. Beispielwelten erst veröffentlichen, wenn Engine den Typ kennt. `docs/code-map.md` und Mechaniken-Katalog ergänzen.

## 11.2 Abschlussadapter

\[IST\] `EventOutcome` hat `story` und `scored`; `recordOutcome` dedupliziert Schritt/Runde, summiert `collected` und merkbare Reward-IDs. EpisodeRun schützt alte Komponenten via Slot. \[SOLL\] Runner selbst meldet Erfolg nur einmal; interne Score-/Attack-Ereignisse werden nicht durchexportiert. Beispiel für Adapter (Imports tatsächlichem Pfad anpassen):

    import type { EventOutcome } from '../../../models/event-runtime.types';

    function toOutcome(result: RunResult): EventOutcome | null {
      if (result.status !== 'success' || !result.objectivesMet) return null;
      return { kind: 'story', collected: result.collected };
    }
    // Host (schematisch):
    // readonly config = input.required<RunnerConfig>();
    // readonly context = input.required<EventContext>();
    // private readonly run = inject(EpisodeRun);
    // private readonly finishStep = this.run.bindFinish();
    // Seed aus run.eventSeed(); null ist Loading/Error, nicht still 0.
    // onSuccess: toOutcome -> once latch -> finishStep(outcome)

`collected` enthält ausschließlich in der Definition zugelassene metrische IDs und nichtnegative sichere Integer, Caps beachten. Der Plattformadapter mappt ggf. Runner-Metriken auf im Missionsziel erlaubte IDs; `energy_cell` im Beispiel zählt erst als Menge, nicht als Währung. Eine bestehende Mission kann `collected_at_least` nutzen. Interne Distanz-/HP-/Defeat-Ziele werden vom Core geprüft; für globale Mission Goals neue Typen nur nach separater Entscheidung. Keine Überladung der IDs durch unstrukturierte strings oder jedes Partikel. `rewardIds` nur aus vorhandenen autorisierten Content-Paketen, wenn diese Funktion bewusst freigegeben wird; MVP-Missionsreward aus vorhandenen Erst-/Wiederholpaketen.

**Zeitmessung:** Core `elapsedTicks` zählt aktive Runner-Spielzeit. Bestehendes `MissionResult.elapsedMs` misst nach ADR-035 die Zeit je beendeten Schritt und kann Retry/Pause anders zählen. Für Runner Time Trial interne Zielzeit nutzen; kein Anspruch, `elapsed_ms_at_most` entspreche exakt Runner-Ticks. Bei Bedarf später bestehende Output-Felder explizit erweitern. Score und `defeated` sind MVP-Anzeige; kein dauerhafter Highscore ohne geklärtes Speichermodell.

## 11.3 Speicher-/Abbruchfall

\[IST\] Start und Eventfortgang werden als typisierte Aktionen mit Release- und Run-Bindung im bestehenden Journal gesichert. Belohnung erst nach erfolgreicher Mission und atomarer lokaler Speicherung, dann Serverabgleich. Ein bestehender Run wird beim Reload am laufenden Event neu gespielt; Runner speichert MVP keine Mid-Run-Frames. Result-Grenze prüft Lauf-ID, Schritt etc. Runner übernimmt diese Regeln:

- Start: gegebener Event-Seed, bestehender Release-Kontext; kein eigenes Profil, keine neue DB-Tabelle.
- Während Run: nur RAM; kein POST pro Tick oder Pickup, keine Rohdaten des Input-Logs im Save.
- Erfolg: einmal `bindFinish(outcome)`; vorhandenes UI zeigt erst bestätigte Ergebnisse gemäß ADR-034/035. Lokales Schreiben kann scheitern und über bestehenden Weg erneut versucht werden.
- Failure/Abort: keine Event-Buchung und kein Reward. Beim Verlassen die bestehende EpisodeResume-/Abbruchsemantik verwenden; bei Fortsetzen beginnt unfertiger Runner von Anfang mit demselben Seed. Echte Mid-Run-Checkpoints erst später mit versioniertem kleinen Zustand und ausdrücklicher Save-Entscheidung.
- Zweites Gerät/neuer Schritt oder Release-Wechsel: verspätete Rückmeldung verworfen (Slot/Revision); kein Merge von Punkten oder Konten. Lauf bleibt an alten Release gebunden.
- Vorschau: keine dauerhaften Spielstände oder rewards; keine direkte Autorenschreibroute aus Gameplay.

\[IST\] Vertrauensgrenze: Server validiert Struktur, Rechte, Release und Revision, nicht die Spielregeln. Manipulierter Browser kann eigenen Save beeinflussen. \[SOLL\] MVP bleibt Einzelspieler; keine öffentliche wettbewerbliche Rangliste oder handelbare Rewards. Falls später Rangliste mit Integritätsanspruch gewünscht, separate ADR für autoritative Prüfung bzw. Replay-Verifikation; nicht per clientseitigem Hash Sicherheit behaupten. Netzwerk- und Save-Fälle sind mit bestehender Oberfläche zu behandeln.

# 12 · Rendering, Assets, Audio und Mobile UX

\[SOLL\] Babylon-Adapter erstellt rechtshändige Scene und geeignete Perspektivkamera. Er mappt Entity-ID stabil auf Mesh/Instance, führt Animationen rein visuell aus, nutzt Frustum-Culling und feste Qualitätsprofile. Loader lädt nur Content über genehmigte, releasegebundene URLs (`ContentService.assetUrl` ist vorhanden; exakte Rollen/Loader-API prüfen). Keine global sichtbare zweite Render-Schleife. Asset-Vorbereitung vor Countdown: benötigte Modelle/Shader/Textures und erste Chunks. Fehler bei kritischem Collider-/Player-Asset blockiert Start; optionale Dekoration kann auf neutrale Form zurückfallen, ohne Regeln zu ändern.

| **Asset**           | **Vorschlag**                                                                                                                                |
|---------------------|----------------------------------------------------------------------------------------------------------------------------------------------|
| Charakter/Fluggerät | GLB/gITF mit klarer Rig-Konvention, Standardanimationen idle/run/jump/slide/flight/hit                                                       |
| Chunk               | wiederverwendbare Module, gepackte Materialien, separate Collider-Metadaten                                                                  |
| Beleuchtung         | Lightmaps in Blender, begrenzte dynamische Lichter/Schatten gemäß ADR-032                                                                    |
| Texturen            | GPU-komprimierte KTX2 falls kompatibel, Mipmaps, Atlas, ≤ 1k im Low-Profil als Startpunkt                                                    |
| Audio               | vorhandener Sound-/Narration-/Mute-Pfad; kurze Effekte mit Limit, optionaler vorab freigegebener Musik-Asset; kein Autoplay vor Nutzeraktion |

\[IST\] Projekt bevorzugt freie Vorlagen CC0-1.0 bzw. CC-BY-4.0 mit Provenienz/Urheber/Lizenz und weltbezogenem `art_style`. \[SOLL\] Originale Assets erstellen bzw. freigegebene Vorlagen verwenden, keine nachgebaute geschützte Figur oder originale Spielstrecke. Creator-Lieferung mit Origin/License, Medienrollen und Asset-Bibliothek gemäß AGENTS.md. Keine Assets werden für dieses Dokument produziert. Assetprüfung: externe URLs in GLB-Referenzen verbieten oder über zulässige releasegebundene Auflösung führen; Limit für Dateigröße, Texturen, Material-/Bone-Zahl gegen missbräuchlichen Content. Keine Scripts, Shader-Code aus fremdem Content oder beliebige HTML-Fragmente.

UI bleibt Questoria-Bühne (`<main class="stage">`, Höhe geerbt). Canvas nimmt nur verfügbaren Bereich, ResizeObserver passt Renderfläche bevorzugt ohne Layoutschleifen an. HTML/CSS HUD mit Signals und OnPush, Hauptaktionen als echte Buttons mit ausreichend Trefferfläche (44 CSS px als Ziel); Fokus nach Pause/Retry sinnvoll setzen. Keine Angular-Updates für jeden Mesh-Transform. Geometrie nicht über DOM rendern. Ton und reduzierte Bewegung nach vorhandenen Einstellungen; visualisiere Informationen, die akustisch angekündigt werden, auch im HUD. HUD kann im Hoch- und Querformat umordnen; safe-area insets, keine globale Scroll-Sperre außerhalb der Bühne. Fehlender WebGL2-Support: verständlicher Fehler und zurück zur Mission/Karte, kein Fake-Erfolg.

# 13 · Nichtfunktionale Anforderungen und Performance

\[IST\] Verbindliches Ziel für produktive 3D-Szene laut ADR-032: Zieltablet mindestens stabile 30 FPS und p95 höchstens 33,3 ms. \[SOLL\] Runner-Ziel auf geeignetem Mittelklassegerät: stabile 60 FPS und p95 ≤ 16,7 ms. Tatsächliche Geräte, Qualität und Dauer dokumentieren, keine generischen FPS-Versprechen. Aufwärmen 15 s, danach 120 s gleiches repräsentatives Chunk-/Combat-Szenario; zusätzlich 10-min-Endless-/Loop-Stressprofil und 5 Start/Stop-Zyklen. Mindestens Android-Zieltelefon, Zieltablet, Desktop (und iOS Safari falls Zielplattform bestätigt). Bei niedrigerer Bildrate gleiches Gameplay; 30-Hz-Fallback rendert 30, Sim bleibt 60 Hz.

| **Messgröße**                       | **MVP-Ziel / Ausgangsbudget**                                                                                                                                 |
|-------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Render-Frame p95                    | ≤ 33,3 ms Zieltablet; Stretch ≤ 16,7 ms auf 60-Hz-Mittelklasse                                                                                                |
| Sim-CPU p95                         | ≤ 3 ms für einen Tick in repräsentativer Last, separat messen                                                                                                 |
| Input → sichtbare Reaktion          | p95 ≤ 100 ms bei 30-/60-Hz-Profil (Messverfahren protokollieren)                                                                                              |
| Aktive Entitäten                    | ≤ 256, davon Projektile ≤ 64; kosmetische VFX getrennt gedeckelt                                                                                              |
| Visible draw calls                  | ≤ 100 Low-Profil als Startbudget; Instancing / Thin Instances wo geeignet                                                                                     |
| Sichtbare Tris                      | ≤ 150k Low-Profil als initiale Obergrenze, Qualität gegen Bild prüfen                                                                                         |
| Initiales komprimiertes Slice-Paket | ≤ 12 MiB inkl. Renderer-Chunk und notwendigen Assets als Ziel, messen getrennt                                                                                |
| Warmstart                           | ≤ 2 s bis Ready mit vorhandenem Asset-Cache; Coldstart separat bei definierter Verbindung messen                                                              |
| Leak-Gate                           | 5× betreten/verlassen: keine zusätzlichen aktiven Loops/Listener/Szenen, Pool-/GPU-Ressourcenzahl zurück auf Basis; Heap-Trend nach GC ohne lineares Wachstum |

**Performance-Maßnahmen:** Object Pools für Entitäten, Projektile und VFX (maximal begrenzt); Babylon Instances/Thin Instances für wiederholte statische Elemente; wenige Materialien und Beleuchtung; AssetContainer oder Äquivalent mit eindeutiger Ownership und expliziter Dispose-Strategie. Cleanup beendet Loader/Worker, listeners, observer, Timer und Audio; Babylon scene/engine nur freigeben, wenn dieser Host sie besitzt. Gemeinsame Ressourcen ref-counten. Caching bleibt geschützt (`private`, releasegebunden); kein öffentlicher Service-Worker-Cache für geschützte Inhalte. Sessionwechsel darf keine Medien anderer Nutzer über UI zeigen.

Dynamic resolution: z. B. feste drei Render-Skalen 1,0 / 0,85 / 0,65 mit devicePixelRatio-Cap 1,5; bei anhaltend schlechtem p95 über 3 s eine Stufe senken, erst bei 10 s Reserve anheben. Änderungen höchstens alle 3 s, Hysterese; dann Schatten und rein kosmetische Partikel vereinfachen. Keine Hindernisse oder Gegner wegoptimieren. Browser-Performance nur per Messung vergleichen, kein nativer Android-Build im MVP.

**Metriken:** rAF-Intervalle (p50/p95/p99), Simulationskosten, Anzahl Ticks pro Frame, dropped debt, Render-Auflösung, draw calls, sichtbare Dreiecke, aktive Entities, Assetbytes, Ladephase, Input-Zeitstempel. Diagnosemodus lokal, nicht standardmäßig personenbezogene Telemetrie übertragen. Messbericht mit Modell/OS/Browser, Display-Hz, Orientation, Profil, Seed, Strecke, Auslastung und thermischer Situation. GPU-/Heap-Messwerte nur wenn Browser bereitstellt; ansonsten als unbekannt kennzeichnen.

# 14 · Risiken, Qualität und offene Entscheidungen

| **Risiko**                            | **Gegenmaßnahme**                                            | **Frühindikator**                           |
|---------------------------------------|--------------------------------------------------------------|---------------------------------------------|
| Unfaire zufällige Strecke             | konservative Erreichbarkeit, Recovery-Fallback, feste Muster | keine valide Exit-Menge/erzwungener Schaden |
| Core zu generisch                     | zwei konkrete Slices, Erweiterung erst bei Bedarf            | mehr Abstraktionen als Gameplay             |
| Babylon-Import vergrößert Hauptbundle | lazy Event, prüfen ob vorhanden, Profiling                   | Hauptmenü lädt Runner-Code                  |
| WebGL/Hitbox-Fehler                   | sichtbare Debug-Volumes, swept checks                        | Kollision ohne sichtbaren Kontakt           |
| doppelte Belohnung                    | nur bindFinish + bestehende atomare Vergabe                  | zweiter Outcome bei Retry/Reentry           |
| Content-Widerruf/Releases             | bestehende Access-Guards, keine freien URLs                  | fehlende Release-Bindung                    |
| UI-Ruckler bei hoher Spawnrate        | Core unabhängig von Angular-CD, Pooling                      | unnötige Signal-/DOM-Updates                |
| laufende Projektplanung               | Phase 0 Gate, kein paralleler Plan ohne Freigabe             | Konflikt mit STATE.md                       |

**Entscheidungsliste vor Implementation:** (1) Timing innerhalb aktueller Projektroadmap; (2) Babylon-Version und eventübergreifende Scene-/Loader-Integration; (3) Asset-Rollen und Schema-Erweiterungs-Hooks (GLB, Texture, Lightmap); (4) Zielgeräte und Orientierung; (5) Runner-Story-Ausgang + Retry/Resume und Sterne mit realem Missionsschema; (6) welche Ressourcen-IDs als `collected` gezählt werden und welche Rewards der Creator definieren darf; (7) Mindest-Engine-Version/Content-Validierung; (8) ob und wann nahtloser Moduswechsel, Highscore, Loadouts, Boss, Endless freigegeben werden. Änderungen an bestehender Architektur per Projekt-ADR klären, nicht in diesem Entwurf als beschlossen ausgeben.

# 15 · Implementierungsplan für Codex

\[SOLL\] Aufwand in konzentrierten Entwicklungstagen, keine Terminbindung. Slice A (Ground) 3–6, Slice B (Flight) 3–6, Foundation/Integration/Abnahme 5–9; Ausbau 5–12 zusätzlich. Assets, Authoring-Hooks, Gerätebesonderheiten und laufende Questoria-Planung können den Aufwand erhöhen. Jede Phase endet mit Report-Back (geänderte Dateien, Build/Lint, manuelle Evidenz, Grenzen, offene Punkte). Keine Tests/Frameworks installieren, solange Repo-Konvention unverändert ist. Kein Commit in diesem Dokumentauftrag. Bei tatsächlicher Implementation Git-/Plan-Vorgaben aus aktuellem AGENTS.md beachten (am gelesenen Stand direkt master; keine Branches/Worktrees).

| **Phase / Aufwand**                 | **Arbeitspaket und Ergebnis**                                                                                                                                                                      | **Abnahme-Gate**                                                     |
|-------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------|
| 0 · Bestandsprüfung (1–2 T)         | Aktuellen Stand/ADRs, Assetrollen, Babylon-Loader/Lockfile, Event- und Save-Verträge, Authoring-Validatoren, Geräte klären. Plan nach bestehender Reihenfolge einordnen; Scope/Version bestätigen. | G0: freigegebener Plan; keine offenen Integrationsblocker kaschieren |
| 1 · Runner Foundation (2–3 T)       | Core, fixe Ticks, Input, Snapshot, Babylon-Adapter mit neutralen Testkörpern, Stage-Lifecycle, Pause/Resize/Cleanup; Config-Guard.                                                                 | G1: spielbarer Lane-Wechsel auf Desktop und Telefon; kein Leak       |
| 2 · Ground (3–6 T)                  | Sprung/Slide, Collider, Chunks/Recovery, Collect, feste Strecke, Score/Result/Retry, HUD; Eventtyp registrieren, Beispielmission, bestehender Abschlussadapter und Schema/Toolkit.                 | G2: AC01–AC13 und AC16–AC21 am Slice belegt                          |
| 3 · Flight (3–6 T)                  | Flight-Strategie, Höhenwechsel, ranged combat, Gegner, zweite Definition, gleiche Runtime/Chunk-Ports.                                                                                             | G3: AC14–AC15, Regression Ground, keine kopierte Engine              |
| 4 · Integration/Performance (2–4 T) | iOS falls Ziel, Tablet, Profile, Release-Rechte, Netz/Save, Accessibility, Memory/Frame-Messbericht; Creator-Weg vollständiges Beispiel.                                                           | G4: AC17–AC26; gemessene Leistung auf Zieltablet und Telefon         |
| 5 · Erweiterung (5–12+ T)           | Power-ups, Nahkampf, Character Selection, Boss, Endless, Transition und freie Bewegung ausschließlich nach Priorisierung.                                                                          | G5: je Erweiterung separate neue Abnahme; v1 unverändert spielbar    |

**Abfolge innerhalb des ersten Codex-Auftrags:** erst lesen und Plan bestätigen lassen; dann minimalen Core+Renderer ohne fertige Content-Pipeline zum Laufen bringen; erst danach auf Event Engine und Authoring registrieren. Die früheste vollständige spielbare vertikale Scheibe ist Ground, Flight beweist Wiederverwendbarkeit. Nicht zuerst sämtliche späteren Modi abstrahieren. Eine neue Konfiguration für einen zweiten Ground-Slice darf keine neue Core-Datei benötigen.

# 16 · Akzeptanzkriterien und manuelle Prüfmatrix

Alle Kriterien sind offene Soll-Abnahmen, nicht ausgeführte Tests. Für jeden Lauf Seed, Config-/Release-ID, Gerät, Datum und Ist-Beobachtung festhalten. Evidenz als Screenshot/kurzes Video oder Messwerte im vorgesehenen Report-Back; niemals sensible Sessiondaten mitschreiben. Build und Lint als verbindliches Gate vor Commit: `cd frontend && npm run lint && npm run build`; falls Autoren-Validatoren betroffen auch bestehendes PHP-Lint im Backend. Kein neues Test-Script oder Framework. Im Debug-Modus vorhandenen Seed/Hitbox/Chunk-Status sichtbar machen; keine Manipulation produktiver Saves für die Abnahme.

| **ID** | **Given / When / Then – Abnahme**                                                                                                                                                                             |
|--------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| AC01   | Ground startet mit drei Lanes. Je Swipe/Taste genau ein Wechsel, am Rand Clamp, keine Doppelaktion; 20 abwechselnde Inputs reproduzierbar.                                                                    |
| AC02   | Hürde, Überhang und offene Lane: Sprung und Slide passieren die passenden Hindernisse; unpassende Aktion verursacht Treffer; Collider auch bei Maxspeed wirksam.                                              |
| AC03   | Gleicher Seed, Definition und tickidentische Inputfolge: gleiche Chunk-IDs, Treffer, Score und Result in derselben Engine-Version; reine Render-FPS ändern sie nicht.                                         |
| AC04   | Generator bei ungültigem Kandidat: begrenzter Retry, validierter Recovery-Fallback; fehlender Fallback erzeugt Content-Fehler, kein Hänger.                                                                   |
| AC05   | Szene mit 3 gleichzeitig blockierten Wegen ohne gültige Aktion: vor Spielbeginn/Einfügen abgelehnt; Chunk-Grenzen mit berücksichtigen.                                                                        |
| AC06   | Pickup berührt: genau einmal 1 Einheit, Mesh deaktiviert, HUD aktuell. Zweite Überlappung zählt nichts; neue Instanz in anderem Chunk zählt separat.                                                          |
| AC07   | Drei ungeschützte Treffer außerhalb Invulnerability führen zu genau einem Failure; gleiche Quelle während Schutz kein mehrfacher Abzug.                                                                       |
| AC08   | Ziel 180 m erreicht, Pflichtziele erfüllt: einmaliger Success; fehlendes Ziel Failure, nicht Missionserfolg. Bei gleichzeitig tödlichem Treffer Failure.                                                      |
| AC09   | Pause/Tab-Wechsel: Zustand, Timer, HP, Strecke frieren ein; bewusst Resume, keine aufgestauten Swipes; keine Sprünge bei rAF-Aussetzer.                                                                       |
| AC10   | Failure und Retry: HP, Score, Objectives zurückgesetzt, gleicher Seed; Controller/alte Events verworfen; kein persistenter Reward.                                                                            |
| AC11   | 30/60/120-Hz-Renderprofile bei ausreichend CPU: gleiche Simulationsgeschwindigkeit und Bewegungsdauer; Statistik vergleicht Ticks, nicht Display-Hz.                                                          |
| AC12   | Touch, Tastatur, sichtbare Buttons; Fokus und Pause erreichbar; Gesten außerhalb Spielbereich behalten normale UI-Funktion.                                                                                   |
| AC13   | Zwei Ground-Konfigurationen ändern Strecke und Regeln ausschließlich per Content; gleicher lazy Eventtyp und dieselben Systeme.                                                                               |
| AC14   | Flight mit drei Lanes und drei Höhen: alle neun Kombinationen erreichbar, Ränder begrenzt, richtige Reaktionen bei Hoch-/Tief-Hindernissen.                                                                   |
| AC15   | Fernkampf: Cooldown begrenzt, Projektil trifft nur gültiges Ziel, Treffer zerstört Gegner genau einmal; sichtbares Feedback; kein Schaden aus falscher Lane/Höhe.                                             |
| AC16   | Vollständig erfolgreicher Runner zwischen Dialog und Reward: Typ-Registry lädt ihn, ein `story`-Outcome, Episode setzt genau einen Schritt fort, keine neue Quiz-Wertung.                                     |
| AC17   | Mission mit `collected_at_least`: Menge in bestehendem MissionResult korrekt, Erst-/Wiederholpaket gemäß Plattform; kein separater Runner-Kontostand. Doppeltes Abschluss-Signal erzeugt keine Doppelvergabe. |
| AC18   | Während Run verlassen/neuladen: bestehender Fortsetzen-Pfad; unfertiger Runner startet neu mit Release und Seed, keine alte Teilbeute; Preview ohne persistente Belohnung.                                    |
| AC19   | Release A im Run, B aktiviert: A bleibt gebunden. Geschützte Dateien ohne Welt-Grant verweigert, fehlendes Asset verständlicher Fehler; keine öffentliche URL.                                                |
| AC20   | Offline nach vorgeladenem Run bzw. Save-Konflikt: Abschluss benutzt bestehendes Journal und zeigt Status, Fremdgerät-/Slot-Konflikt überschreibt nicht unbemerkt. Bei Speicherfehler kein fingierter Erfolg.  |
| AC21   | Ungültiges JSON (NaN/negative Dauer, fehlende ID, falscher Modus, Asset unbekannt, unerreichbares Pflichtziel) im Authoring/Runtime: konkrete Fehlermeldung statt leerer Szene.                               |
| AC22   | Zieltablet \> 120 s Messung: p95 ≤ 33,3 ms und stabile 30 FPS; 60 FPS Stretch auf Mittelklassegerät; Tabellenwerte §13 belegen. Falls Gate verfehlt: Profiling + Fix, keine Abnahmebehauptung.                |
| AC23   | 5× Event rein/raus und Retry: keine mehrfachen Loops, Listener, Audio oder Szene, alte Loader stoppen; kein linearer Speicheranstieg.                                                                         |
| AC24   | Hoch-/Querformat, Pause-Menü, reduzierte Bewegung, Mute, WebGL-Kontextverlust: zugängliches HUD und sicherer Fehler-/Resume-Pfad; Gameplay-Ziele unverändert.                                                 |
| AC25   | Nicht-Runner-Missionen und Hauptnavigation funktionieren; Hauptbundle lädt Runner-Renderer nicht vor Runner-Eintritt; keine Änderungen an Bestandswerten, Sternen oder Content-Verträgen.                     |
| AC26   | Creator erstellt Runner in geschütztem Entwurf, validiert, spielt Preview, veröffentlicht/aktiviert einen Release im vorhandenen Prozess; bestehende Welt ohne Runner bleibt gültig.                          |

## Definition of Done

- Beide Referenz-Slices spielbar und alle MUST-Kriterien abgenommen; offene SHOULDs dokumentiert und nicht als fertig markiert.
- Build/Lint (und ggf. bestehende PHP-Gates) grün, keine neuen Test-Setups; keine TypeScript-Strict-Ausnahmen.
- Kein neues Gameplay-REST, keine zweite Save-/Wirtschaftslogik, kein Renderer-Mischbetrieb.
- Release-/Asset-Schema, Autoren-Toolkit, Code Map und Mechaniken-Katalog aktuell; Beispielkonfigurationen valide.
- Geräte-/Performancebericht mit realen Messwerten, Fehlerpfaden und Wiederholbarkeit; Zieltablet-Gate ausdrücklich abgehakt oder als Blocker.
- Freie/eigene Assets mit Lizenz/Origin, keine ungeklärten Rechte. Keine Änderungen oder Deploys ohne passenden Plattformprozess.

# 17 · Quellen und Status

Alle Repo-Quellen stammen aus [Aalphones/Questoria – master](https://github.com/Aalphones/Questoria/tree/master) (Auswahl am 24.12.2026). Blob-ID-Präfixe identifizieren die dabei gelesenen Dateiinhalte, nicht den Branch-Commit. Links sind Navigationshilfen und können mit dem Branch weiterwandern. Bei Widerspruch gilt neuester freigegebener Repo-Vertrag. Frühere Chat-Konzepte sind nur Designinput, keine Quelle für vorhandenen Code.

| **Ref** | **Gelesene Datei(en), Blob-Präfix und Aussage**                                                                                                                                                                                                                                                                                               |
|---------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| R1      | [AGENTS.md](https://github.com/Aalphones/Questoria/blob/master/AGENTS.md) `0e162419` – Regeln, Creator, Stack, Assets; [PROJECT.md](https://github.com/Aalphones/Questoria/blob/master/docs/PROJECT.md) `64faba15` – Hierarchie/Scope                                                                                                         |
| R2      | [frontend/package.json](https://github.com/Aalphones/Questoria/blob/master/frontend/package.json) `52034515` – tatsächliche Angular-/TS-Dependencies                                                                                                                                                                                          |
| R3      | [ADR-032](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/032-renderer-licht-und-25d.md) `4da2b527` – Babylon, Tablet-Budget                                                                                                                                                                                                |
| R4      | [ADR-004](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/004-event-engine.md) `b75872c8` – Eventliste, kein Gameplay-Backend                                                                                                                                                                                               |
| R5      | [event-type-map.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/features/episode/event-type-map.ts) `6a8af990`; [content.types.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/models/content.types.ts) `4889e61b` – Registry/Guards und geschlossene Typen                                   |
| R6      | [ADR-030](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/030-release-schnitt.md) `812105f8` – Release und Laufbindung                                                                                                                                                                                                      |
| R7      | [ADR-029](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/029-geschuetzte-auslieferung.md) `02a708d6`; [ContentService](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/services/content.service.ts) `e0afe77b` – geschützte Medien und Kontext                                                         |
| R8      | [episode-run.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/features/episode/episode-run.ts) `e5937dd9`; [variation.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/services/variation.ts) `c63f3247` – Seed, Slot, Finish                                                                   |
| R9      | [event-runtime.types.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/models/event-runtime.types.ts) `446c424e` – EventOutcome, EventContext                                                                                                                                                                           |
| R10     | [pokemon-catch.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/features/events/pokemon-catch/pokemon-catch.ts) `122f95a5`; [episode.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/features/episode/episode.ts) `353a489e` – Component-Integration                                           |
| R11     | [mission-result.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/services/mission-result.ts) `5ba04ed6`; [ADR-035](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/035-missionsergebnis-und-vergabe.md) `501db915` – Mengen, Ziele, Reward und Trust                                                 |
| R12     | [ADR-034](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/034-spielstand-und-konflikte.md) `8fc2fd86`; [world-actions.ts](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/services/world-actions.ts) `9d49024a` – Journal, Revision, Speicherung                                                        |
| R13     | [Angular-Konvention](https://github.com/Aalphones/Questoria/blob/master/docs/conventions/angular.md); [TypeScript](https://github.com/Aalphones/Questoria/blob/master/docs/conventions/typescript.md) `838c1f44`; [Testing](https://github.com/Aalphones/Questoria/blob/master/docs/conventions/testing.md) `559d197a` – strikte Konventionen |
| R14     | [JSON_SCHEMA_REFERENCE.md](https://github.com/Aalphones/Questoria/blob/master/data/_authoring/JSON_SCHEMA_REFERENCE.md) `e5d14119` (Auszug) – v2 Content, Goals, Outputs                                                                                                                                                                      |
| R15     | [STATE.md](https://github.com/Aalphones/Questoria/blob/master/STATE.md) `d4ca090f`; [code-map.md](https://github.com/Aalphones/Questoria/blob/master/docs/code-map.md) `8701b897` – aktueller Plan, Feature-Orte                                                                                                                              |

**Ende des Entwurfs.** Die Leistungsbudgets, Eingabe- und Bewegungswerte, TypeScript-Entwürfe und neuen Schemafelder sind Umsetzungsvorschläge. Kein Code wurde im Repository verändert. Kein Build, keine Geräteabnahme und keine Content-Freigabe wurden durchgeführt.
