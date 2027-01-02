# Hill Climb Profile (reproduzierbare lokale Adapterabnahme)

## hill-sailing-v1 (Paket 5)

Aktivierung: `physics_profile:"hill-sailing-v1"` mit `mode distance` (oder weggelassen), `brake_control:true`, `allow_upgrades:false`, ohne `coins`, `vehicle_animation`, Anhänger oder Endlosmodus. `sailing` trägt Rumpfbild, getrennte Auflagepunkte `bow`/`stern`, Masse, Feder, Dämpfung, Segelkraft, Windrichtung, gemeinsame Wasserdefinition (`water` mit mindestens einem physischen Wellenzug; dekorative Züge wirken nicht), aufsteigende `safe_marks` (erste am oder vor `track_start_x`), optional `paddle` (Standard 30 Ticks Schub mit halber Segelkraft, 300 aktive Ticks bis voll, Ladung startet voll), `pursuit` (nicht zusammen mit `projectiles`), `projectiles` (feste Flugbahn und Einschlagszone, `at_x` nach dem Start, Vorwarnung ≥10 Ticks), `obstacles` in aufsteigender Reihenfolge, `routes` als erlaubte Varianten-Kennungen und `finish:"breakthrough"` mit `breakthrough {x, min_speed}`. Die Replay-Hülle ist `{"profile":"hill-sailing-v1","route"?:...,"actions":[...]}`; nur Eingaben werden gespeichert, die Wasserphase beginnt deterministisch bei Tick 0 und wird bei jeder sicheren Rücksetzung mit Schub und Ladung zurückgesetzt. Laborfixtures: `sailing-pursuit.json` und `sailing-projectiles.json`; Proben: `php tools/physics-hill/sailing-probe.php` und `node tools/physics-hill/sailing-probe.mjs`. Live-MCP, Gerätegefühl und Bildabnahme bleiben offen.

## Hill Climb rigid v1 (reproduzierbare lokale Adapterabnahme)

Aktivierung: ausschließlich Mission/event hill_climb, physics_profile:"hill-rigid-v1",
mode:"distance" (oder Modus weggelassen), vehicle_kind:"wheeled", brake_control:true.
Geschlossene statische Strecke bis 450m, erster Abschnitt ≥4m mit |Steigung|≤0.12; gemeinsame echte 2D-Polyline bis 256 Punkte.
**Keine** Migration bestehender Legacy-/Huf-/Endlosprofile. Huf-/Endlosstreaming später separat, nicht als neues fertiges Profil ausgeben.
Die bestehende release-gebundene Bergfahrt-Garage bleibt maßgeblich; die neue RLE-Eingabehülle ist explizit
{"profile":"hill-rigid-v1","actions":[...]}. Legacy-Arrays werden nicht in neue Physik uminterpretiert.
Nur der unabhängig auf gleicher Konfiguration und Garage rekonstruierte Sieg vergibt den Wallet-Ertrag, nicht das UI-Ergebnis.
Profile-Laden geschieht vor synchronem Journal-Replay; kein generelles WASM-Laden in Galaxy/Legacy.

## Tatsächlicher Fixture-Nachweis

lab-tractor.json ist die autorisierte echte Mission 6a1c23f68117dc803a42e6d9a0a10ac2, release c1ad9647ca7702be4549a937cfc244ca, aus der Welt Mechanik-Labor.
14 Trackpunkte, 220m, max_ticks 3600, initiale 0 Münzen, Motor/Reifen/Nitro Stufe 1, 12 Tokens à5.
Nur neue Profilflag/Brakes und **Fixture-only** Fahrzeuglayernamen wurden für die technische Probe hinzugefügt.
Zuerst historischer Repo-Test (gleiche Geometrie, 2er Münzen und andere Garage) diente Kalibrierung; finale Zahlen aus dieser tatsächlichen Release-Konfiguration.

- Vollgas: 1931 Ticks (32.18s), Sieg; dosierte, grade-aware Eingabe: 1999 Ticks (33.32s), Sieg.
- Je 12 IDs/60 Münzwert, 150/142 Ticks genau ein Rad am Boden, 101/102 Flugticks; echte Landungsimpulse bis22.97 N·s; Federweg-Längenspanne .062–.508m/.044–.508m. Dämpfung und Gelenkgrenzen bleiben elastische numerische Solverbedingungen, kein künstliches Stützsetzen.
- 1.5s Bremsen am Beispielabschnitt 8.62→2.29m/s; tatsächliche Gewichts-/Feder-/Traktionsvarianten liefern andere Wege/Last und Schlupf. Im realen Core wirken nur joint motor, materials, gravity und damping. Kein zusätzliches Chassis-Thrust, keine Teleport-Stützhöhe.
- Teilcheckpoint und Fortsetzen exakt, Neustart desselben Versuchs erhält gesammelte IDs, erneutes Einsammeln nicht möglich.
- Aktueller synchroner Welt-Reducer muss denselben gespeicherten Terminal-Replay prüfen; fremde Teilreplays und doppelte Terminal-Tokens abgelehnt; Savecodec und PHP schützen Format/Grenzen.
- Einheitliche tatsächliche Inputmapping-Aufrufe Touch/Maus/Tastatur/Controller geben identische solver inputs. Canvas-Aufrufprobe mit rein technischen Fixture-Bildern prüft 5 Zeichnungen: 2 Federungen, 1 Körper, 2 Räder; tatsächliche Weltposition/Rotation/Pivot/Diameter/Length. Keine tatsächliche Smartphone-/Browser-/Art-Abnahme behauptet.

    node tools/physics-hill/run.mjs
    php tools/physics-hill/probe.php

Vorhandene Legacy-Probe bei Node24 mit esbuild bundlen, da direkter ts Import extensionless auf diesem Baseline fehlschlägt.

## Verbindliche 4 neue Raster-Layer für den Medienauftrag

Lab hat bereits eine passende Hintergrundillustration und Pedal-Art; Library-Suche nach standalone Karosserie/Reifen/Federung fand keine passende geprüfte Art. Heimat-Traktor-Frames sind montierte Figur/Räder und privat projektbezogen; RC Reifenstapel und Lab-Lenkrad sind keine Radteile. Keine Wiederverwendung dieser unpassenden Bilder. Keine neuen GPU-Aufträge durch Implementierung. Eigener, stilistisch zusammengehöriger blauer Traktor für Mechanik-Labor, Ausrichtung sauber seitlich nach rechts, nicht kopierter Markenlook.
- **body_asset_id:** frei stehende Karosserie mit Kotflügelöffnungen/Chassiskörper, ohne Reifen, ohne eingefrorene Feder/Schlagschatten. Nominale body_width 3.35m, normalisierter body_pivot x=.50/y=.65 nur Guide; final an echter Karosserie registrieren. Chassis-Collider halfsize1.29×.32m, Schwerpunkt (.12,-.20)m und Trägheit10.5, niedrige Unterkante mit echter Radfreiheit.
- **rear_tire_asset_id**: rundes authentisches Traktorrad, Seitenansicht, Mittelpunkt exakt halbe Rasterbreite/-höhe; physisch Durchmesser1.24m. **front_tire_asset_id**: passend, Durchmesser.88m. Quadratisches RGBA mit Alpha-Boundingbox nahezu am Rand und rotationssymmetrischem Zentrum, keine abgeschnittenen Reifen, keine eingebrannte seitliche Schattenfläche; gleicher Artstil, unterschiedliche Dimensionen und bei Bedarf gleiches Rastermotiv nur korrekt skaliert.
- **suspension_asset_id:** ein geradlinig senkrechtes federndes Teleskop-/Strut-Raster, oberes Ende exakt oben, unteres exakt unten; kein eingefrorener Fahrzeugkontext, Breite visual .18m, tatsächliche Länge aus Solver. Zwei Instanzen zwischen realen chassis/axle anchors; Chassis lokale x±1.05m, y=-.24(rear)/-.42(front), Feder-Ruhelänge .42m und nominelle Slidergrenzen .10–.66m.
- Optional noch echtes neutrales Bodenmaterial/coin/goal passend zum Lab; bestehende Asset-IDs vorher prüfen. Die neuen vier tatsächlich validierten sprite-Rollen sind obligatorisch, kein gezeichnetes Fahrzeug-Fallback und keine gebackenen Räder beim opt-in. Media/geometry/alpha QA + tatsächliche Zielgeräteprüfung bleiben separat. Worker native inkl Rundung ≤2MP.
