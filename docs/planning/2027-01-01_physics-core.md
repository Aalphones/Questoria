# Physics Core – Architekturentscheidung und Umsetzungsplan

Stand 01.01.2027, Basis `29f9c0cab057e6e03848db840f64d0ae6d9c9726` nach P0 `4505baa1679eb17eca4841b2388b91e6c33cac5d`. Quelle: Questoria-Vorschlag `c69563889cde067fe470f94ebabd63f4`, V4 und nachfolgender ausdrücklicher 2D-/3D-Architekturauftrag. Der Spike verändert keine vorhandene Mechanik und fügt **keine Produktionsabhängigkeit** hinzu.

## Entscheidung

Genau **Rapier 2D, deterministische Compat-Variante 0.21.0** als erster produktiver Backend-Kandidat. Offizielles TypeScript-/WASM-Paket, Apache-2.0, lockfile SHA512 geprüft; kein SIMDeinsatz oder zweite Engine. Die getrennte 3D-Variante derselben Familie ist ein späteres Backend hinter demselben dimension-neutralen Vertrag: keine 3D-Bibliothek heute installieren, kein 3D-Renderer ersetzen, keine Behauptung, dass 2D-Assets oder 2D-Snapshots automatisch 3D-kompatibel sind. Babylon.js bleibt der produktive Renderer gemäß ADR-032. Rapier ist eine Physikbibliothek, kein Renderer.

Relevante Primärquellen:
- https://www.rapier.rs/docs/user_guides/javascript/determinism/
- https://github.com/dimforge/rapier.js/blob/master/CHANGELOG.md (Standard-Build enthält seit Einführung der separaten deterministic-Flavour nicht mehr enhanced determinism)
- https://www.npmjs.com/package/@dimforge/rapier2d-deterministic-compat
- https://github.com/dimforge/rapier (Apache-2.0; getrennte 2D-/3D-Kompilierungen)
- https://github.com/Birch-san/box2d3-wasm (aktuelle Webbindung MIT, v7.0.1 im Vergleich; Snapshot/Restore und StateHash tatsächlich vorhanden)
- https://box2d.org/documentation/md_faq.html (native Upstream-C-Engine; plattformübergreifende Deterministik ab 3.1)
- https://box2d.org/documentation/md_simulation.html

Box2D3-WASM/compat 7.0.1 ist ein ernsthafter und hier tatsächlich getesteter Kandidat; keineswegs eine veraltete Webbindung. Sein Größen- und Geschwindigkeitsvorteil ist erheblich. Es bleibt ausschließlich ein isolierter Test-Dependency in tools/physics-spike, wird nicht vom Spiel eingebunden. Für die explizite spätere 3D-Anforderung bevorzugen wir das kompatible API-Konzept und die gemeinsame Rapier-2D-/3D-Familie, vorhandene JS-Typen, direkte Kontaktkräfte und einfachere Ownership; die 3D-Backendwahl wird dennoch separat anhand tatsächlicher 3D-Messung abgesichert.

## Messung (tatsächlich durchgeführt)

Node 24.24.0, npm 11.21.3; isolierter Registry-Install mit --ignore-scripts, 3 exakte versionierte Pakete, null transitive Abhängigkeiten laut Lock. Dieselbe feste 1/60s Zeitschrittweite; einfache Fall-/Kollisions-/Gelenkfixture, je zwei Läufe. Beide: Bodenkontakt, ruhige Ballauflage y=0.49993m, dünne Wand bei x=25 mit Abschuss 300m/s nicht durchtunnelt, Beginnkontakte und Impulse/Hit-Events, tatsächlicher Drehgelenk-Ankerfehler nach 360 Ticks, exakte Snapshot-Fortsetzung. Gemessene Werte:

| technischer Test | Rapier deterministic-compat | Box2D3-WASM/compat |
|---|---:|---:|
| Fixture CCD max x (m) | 24.87109 | 24.85005 |
| Ankerfehler (m) | 0.0000375 | 0.000308 |
| Snapshotbytes | 6740 | 6837 |
| Exakt gleiche Endsignatur nach Restore | ja, SHA256 | ja, StateHash |
| p95 ms, 63 dynamische + 3 statische Körper, überwiegend im Ruhezustand | .126–.133 | .013–.029 |
| p95 ms, 64 aufwachend gehaltene Körper, periodische Impulse, 2000 Schritte | .347–.428 | .145–.169 |
| p99 ms derselben aktiven Fixture | .648–.785 | .311–.339 |
| Initialisierungsphase ohne Import/Netz/Renderer (ms) | 49–125 | 58–61 |

Zusätzlicher ausgewählter Rapier-Test: Snapshot bei Tick127, weiter bis Tick900 mit identischen regelmäßigen Impulsen, exakt derselbe SHA256 `26442795d453c2274f3149be933ba27839218495e29b960a404db581adf81e82`. Feder mit tatsächlichem SpringJoint, separater fallender Sensor-Körper liefert genau einen Einstieg und einen Austritt. Physische Runtime-Proben sind unter tools/physics-spike wiederholbar; kein Smartphone-/Geräte-/Prod-Spieltest. Headless Chromium Launcher vorhanden, tatsächliches Binary fehlt (`/usr/lib/chromium/chromium`); daher keine Chrome-/Safari-Ausführungsbehauptung. Diese Browser-/Zielgerätemessung ist ein eigenes verbindliches Pilot-Gate. Node-Daten sind keine 4ms-Garantie auf einem Handy.

### Reale Bundle-Probe

Vorhandener esbuild mit minify/browser/ESM/splitting und dynamischem Import: Rapier normaler deterministic-Build scheitert unter der nackten esbuild-Konfiguration an statischem WASM-Modulimport (kein Loader). Kein ungeprüfter Custom-Loader. Offizielle Compat-Variante funktioniert ohne eigenen WASM-Loader: 60B Einstieg, 3,449,459B separater JS-Chunk, insgesamt gzip 1,295,303B / Brotli 955,164B. Box2D Compat: 66B Einstieg, 42,619B JS, 679,444B separate WASM-Datei (expliziter Assetpfad/Copy erforderlich), kombiniert gzip 253,386B / Brotli 193,122B. Größen ohne echte HTTP-Header/TLS/App-Overhead.

Preis des Rapier-Entscheids: rund 762KB zusätzliche Brotli-Nutzlast gegenüber Box2D; bei konstanten 5 Mbit/s idealisiert ca. 1.22 Sekunden reine Mehrübertragung (1 Mbit/s ca. 6.10s), zusätzlich Parsing/Init, keine End-to-End gemessene Startzeit. Der Shell-Initialbudgetfehler bei 1MB darf niemals durch globalen Import oder Budgeterhöhung umgangen werden. Nur tatsächliche Physikmechanik lädt (gegebenenfalls von ihrer Ladeansicht). **Wichtiger konkreter bestehender Konflikt:** frontend/ngsw-config.json lädt derzeit `/*.js` per installMode prefetch. Dynamischer Import alleine reicht also nicht: Core-Integration muss den konkreten generierten Solver-Chunk von diesem eager Shell-Assetgroup trennen (ein explizit reproduzierbarer lazy Pfad/Manifestvertrag), ohne pauschal bisherige Offline-Funktion abzuschalten. Messung von initialem Shell-Zugriff, Solver-Lazy-Request und offline/pinned Release Resume; Browser-Netzwerk/Service-Worker-Tests inkl build ngsw.json. Nur eine ausgewählte Produktionsabhängigkeit im Frontend-Lock; die Vergleichspakete liegen isoliert im Tools-Lock.

## Öffentlicher Gameplay-Vertrag, nicht Solver-APIs leaken

- `dimension: '2d' | '3d'` diskriminiert vollständig deklarative Validierungsvarianten. Version, backend ID, solver version, config hash und released content ID unveränderlich je Run. Kein beliebiges Lua/JS, keine vom Autor gelieferte WASM-Datei.
- Gemeinsame opaque IDs für bodies/colliders/joints/material/sensors/audio events. Body role static/dynamic/kinematic; Massen-, Reibungs-, Restitutions-, Dämpfungs-, Motor-/Grenzkraft- und Materialsemantik gemeinsam. Konkrete Pose/Rotation diskriminiert: 2D Vec2 + rad, 3D Vec3 + normierter Quaternion, 3D rechtshändig/Y oben/Meter (Questoria-Scene-Vertrag). Shape-Familie 2D Kreis/Box/Kapsel vs 3D Kugel/Box/Kapsel, optional validierte Geometrie in eigener Phase. Dimension-spezifische Joint-Achsen und validierte Limits, keine typunsichere Gleichsetzung einer 2D-Pose mit 3D.
- World methods create/step/snapshot/restore/reset/dispose, enqueue begrenzte Eingabeaktionen pro Tick, stabile body IDs und sortierte Eventpaare. Fixed 60Hz, render interpolation getrennt, Reststates, Capacity und CCD, kein Render- oder Audio-Dependency im Core. 3D lazy Backend später, nie gleichzeitig beide Solverbinaries für ein 2D-Level laden. RC bleibt 2D XY + separat entkoppeltes Z-Rad-/Höhenprofil und Kollisionsschicht; keine vorgetäuschte vollständige 3D-Physik.
- Kontakt-/Materialevent vereinheitlicht (tick, pair, phase, materialPair, point, normal, normalImpulse, relativeSpeed, slip, load, joint/motor state); point/normal dimensionsabhängig. Material-Coefficient- und Mischregel explizit prüfen, nicht visuelle Textur als Physik ableiten. Audio/Partikel lesen dieselben tatsächlichen Events. Kontaktkräfte / Impulse klar unterscheiden; bounded aggregation/threshold/dedupe je Tick; kein Replay-Sound.
- Snapshot opaque payload plus sichere Metadaten/Schema-Bounds, release/config hash, deterministische vollständige Eingabeordnung, allein durch eigenen Backend-Typ/Version restore. Offene Eingabeoperationen/inspektierbare Entity-ID-Zustände speichern. Kein beliebiges untrusted Snapshot als Belohnungsautorität behandeln, keine PHP-Doppelsimulation. CLI/CI Probes prüfen exakten Replay/Restore je Backend; Hashvergleich auf Chrome+Safari+Android wenn real verfügbar. Rapier Deterministik gilt nur gleicher Build, stabile Insert/Remove-Reihenfolge und deterministische Initialisierungswerte/Inputs; JS Math.sin/cos nicht unkontrolliert im deterministischen Simulationspfad.
- Keine erzwungene Migration. Jeder Event opt-in versioniert; Legacy Replays/IDs/Progress/Pinned release unverändert. Existing generic Episode/Reward/learning contract, keine zusätzliche Lernpflicht aus Physik. Bounds als Startbudget ca.64 aktive Bodies,32 Joints; p95 4ms Ziel auf Referenzgerät, echte Messung vor Release.

## Arbeitsaufträge und Abhängigkeiten

Alle Aufträge im genehmigten Vorschlag `c69563889cde067fe470f94ebabd63f4`. 11 atomar erstellt, plan `78d147a9e8d5c26f45c9aa9876e784d6` fertig. Dieses Dokument erfüllt den im Plan nachzutragenden Repository-Entscheid; kein erfundener Remote-Commit, der Betreiber übernimmt das Paket.

| Auftrag | ID | Vorgänger |
|---|---|---|
| P1 Solver-Spike | 98bc2b1a46f58320f7229d47b527e404 | Plan |
| P1 Core/Schema/Save | 7dd19ede25e654733da3dfb14046b2cd | Solver |
| P1 Hill | 828fd69362ed24cbce7ed215088a6e00 | Core |
| P1 RC | 9d0ea4afe48097171a08683f843c0482 | Core |
| P1 Platformer | 35eb4c761dba6c643a1f57abd9a1bf36 | Core |
| P1 Kontaktfeedback/Sound | d78daa8da54f534ac0ba30d145d5b8b4 | 3 Profile |
| P1 Pilot-Medien | 02b149e07ae90cbcf1a8ea5bcd8d10cf | 3 Profile |
| P1 3 Lab-Piloten | 80e4b6a649db776a3bec20eef8ca255f | Feedback+Medien |
| P2 Retrofit | ee1b58b3832cfbd134c81001c6393d65 | Lab-Abnahme |
| P3 Puzzle/Drop Merge | d835ec677308f3c207bd0f90fa0ef743 | Lab-Abnahme |
| P3 Puzzle-Content | c2590610add1fc05e29e7f9e7b1c4fa1 | Puzzle |

Core zuerst, keine konkurrierende Solverentwicklung. Danach getrennte Profile mit demselben Core, keine Neuimplementierung der Eingaben/Kamera/Episode:
- **Hill:** Chassis mit eigenem Schwerpunkt/Inertia, getrennte Axle/Radkontakte, tatsächliches Feder-/Dämpferverhalten, radlast-/materialabhängige Kraft und Schlupf, getrennte Rasterkörper/Reifen. 14-Punkte-Traktor echte Vollgas-/Dosier-/Masse-/Feder-/Traktionsprobe. Pferde/Einhorn später Hufkontaktprofil.
- **RC:** echte angular impulses und grip, dynamische Hütchen/Kisten, kontinuierliche Rampen-/Z-Geometrie statt Radius-Sprung. Rampen-Rodeo und Matschgarten plus trocken, identische Bot-/Player-Physik.
- **Platformer:** bestehende kontrollierbare Bewegung behalten; reale rollende Kugel, Kiste, Hebel/Wippe, Hängeplattform/Pendel und Drucksensor, alternative legitime Wege, sichere Checkpoints. V4 sechs Profile: Schienen/Hänge-Gondel, Strömung/Auftrieb, Hebel/Wippe/Kugel, Motor/Rad/Gelenk/Winde, begrenzte lokal rückgeführte Posen, Material-/Massen-/Collider-Änderung. Zuerst konkrete Kugel/Wippe/Hänge-/Schalter-Pilot; Schienen/Motor nach Core, Wasser/Rückführung/Wärme später getrennt begrenzt evaluieren, keine Voll-Fluid-/Zeitreise-Engine und keine 3D-Pflicht. Runner erst nach Platformer-Abnahme: dynamische Hindernisse und klar abgesetzte sichere Puzzle-Zone, kein Zeitdruck bei Konstruktion. Keine pauschale Umstellung.
- Sound über bestehendes VehicleAudio und Sound-Service, physische Kontakt-/Slip-/Load-/Joint-Signale, eigene reale Assets. Passende art, keine sterilen UI-Flächen; actual Worker native max 2MP.
- Tatsächliche 3 Pilotlevel (keine Testbehauptung aus Stubs), verifizierter Replay/Resume/Reset/Reward, echte Rendering-/Touch/Maus/Tastatur/Controller-/Mobile-Performance soweit autorisiert, Nutzer-Gefühl auf Prod separat. Danach gezielte Überarbeitung echter bestehender Level und Puzzle-Profile; keine doppelt gelöste Fusion/Mengenverlust.

## Core-Infrastruktur (lokaler Implementierungsstand, noch nicht ausgerollt)

Die gemeinsamen Verträge und das reale Rapier-2D-Backend liegen in frontend/src/app/services/physics/. Genau ein production package 0.21.0; Angular kopiert das originale Modul als versionierte `/physics/rapier2d-0.21.0/rapier.mjs`, mit eigenem NGSW-Lazy-AssetGroup (install/update lazy). Tatsächlicher Angular-Build: Initial total 82.72KB; Moduldatei 3,452,335B, bitgleich zum gelockten Paket, Hash im generierten NGSW-Manifest, nicht im App-Prefetch-Group, expliziter Apache-JavaScript-MIME-Typ. Noch keine Browser-Netzwerkmessung oder tatsächliches Spiel gestartet. Bestehende Eventmechaniken bleiben ohne neue Felder unverändert.

Tatsächliche gemeinsame Runtime-Probe: Impuls am exzentrischen Angriffspunkt dreht Körper; Sensor 1 Eintritt/1 Austritt, echte maximale Normalimpuls-Summe 19.293, CCD max x24.861 vor Wand25, Hinge-Fehler ≤.000075m, gleicher Impuls bei Reibung .01 vs .95 ergibt Weg 7.47m vs 1.33m; Rope Max 2.000004m, Slider-Motor fährt tatsächlich bis 9.5m und rückwärts bis 7m. Mid-run Restore inklusive wirkender Kraft, identische Eingaben und finaler Zustand exakt. Reale statische/kinematische/dynamische Rollen, Mass-/CoM-/Trägheitsparameter und Materialmischregeln; kontrollierte Kollision/Schlafzustände, 60Hz, CCD, sechs Solveriterationen und vier maximale CCD-Substeps. Ein trusted Profile kann explizit pairFiltering aktivieren; physische Clearance-Probe: gleicher Wagenimpuls bleibt mit Bodenkontakt an x=-0.3m, bei ausgeschlossener Höhenpaarung fährt er bis x=4m ohne Kontaktimpuls. Ohne Pairfilter keine zusätzliche WASM-Hook-Kosten. Keine benutzerdefinierten Autoren-Callbacks. Bei externem Profil-Replay alle Pair-Ausschlüsse aus demselben deterministischen fachlichen Z-Zustand ableiten.

64 tatsächliche aktive Körper bzw. peak awake 64, vollständige Core-Schrittzeit inkl. Kontakt-/Pose-Extraktion auf Node im Cloud-Container variiert (2.23–6.61ms unter parallelem Build/CPU-Konkurrenz, nach Optimierung ohne aktiven Filter in einzeln gemessener Probe 2.91ms). Kein sicherer 4ms-Nachweis für alle Läufe und kein Mobil-Performance-Nachweis; Pilot zunächst mit deutlich weniger aktiven Bodies starten, tatsächliche Zielgeräte messen und erst dann Budget anheben. Verglichen mit dem reinen Solver werden echte Frame-Kopien und JS/WASM Übergänge mitgemessen.

Achsen/Einheiten: Position Meter, Rotation Radiant, Geschwindigkeit m/s, Winkelgeschwindigkeit rad/s, Impulse N·s, Kraft Newton; Capsule-Achse lokal Y. Der Profil-Runtime-Adapter definiert die Koordinatentransformation zum Spielbild (Sideview Y up, RC Planar-X/Y und separate Höhenlogik, 3D später Y up und Quaternion). Die aktuellen ersten Piloten benutzen registrierte Bodies mit je einem Collider und feste deklarative Gelenkpaare. Runtime-Spawn/Remove/Collider-Rebuild, kombinierte Fahrzeugcollider und lokale Pose-Rückführung sind später gezielt als weitere Fähigkeiten desselben Backends zu ergänzen, nicht heute vorgetäuscht. Absichtlich keine zweite Engine.

Direkter Persistenzvertrag: `physicsReplay` als strikt begrenzter 100KB-String im bisherigen run.cursor.interaction (identischer Release-Bindungsschutz), version/backend/config hash, 54000 Tickgrenze, 8192 Input-Aktionen gesamt, max64 je Tick, aufsteigende sparse batches, kein untrusted Solver-Snapshot. Validierung beim Speichern und nochmal config-/Body-/Joint-gebunden beim Aufbau. Lange Rekonstruktionen geben alle 120 Ticks den Eventloop frei, AbortSignal erlaubt Abbruch. Lokale maximal vier Checkpoint-Tokens sind World-intern, kein fremder Token. Für kontinuierliche Fahrzeuge `create(spec,'profile')`; die bestehende fachliche Eingabereplay-Logik des Profiladapters speichert die höherwertige Eingabe statt jede abgeleitete Reifen-/Federkraft. `replay()` ist in diesem Modus absichtlich nicht verfügbar, keine stillen Teilzustände. Motor-, Kontakt- und Sensor-Events werden beim internen Replay nicht an äußere Audio/Reward-Konsumenten übergeben. Stabile Kontakt-ID (tick/pair/phase), jeweils eindeutig pro Frame; nach Rücksetzung/Rekonstruktion muss der tatsächliche Profiladapter seine bestehenden release-/run-/collect-/reward-IDs als getrennten Zustand erhalten. Core vergibt niemals Rewards oder Lern-Evidenz aus bloßer Kollision.

Neue tatsächliche Probes stehen unter tools/physics-core/: Runtime, bestehender SavegameCodec/World-Journal und PHP-Definition/Release-Savevalidator. Die Generic-Authoring-Definitionen physics_world2d/PhysicsCoreRules sind vorbereitet, aber keine neue MCP-Mechanik oder opt-in in bestehende Spielkonfiguration ohne reale Adapter freigegeben. No 3D runtime. Tatsächlicher Browser-/Geräte-/Spielgefühl-/Sound-/Reward-Test des späteren Profilspiels bleibt verbindliches Gate.
