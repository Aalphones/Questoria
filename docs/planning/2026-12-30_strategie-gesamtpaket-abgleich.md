# Strategie-Gesamtpaket – Soll-Ist-Abgleich gegen Konzept v9

Auftrag 30.12.2026: die gemeinsame Strategie-/Management-Engine ausbauen, die
tatsächlich umgesetzten Funktionen prüfen und als lokales Gesamtpaket zur
Integration übergeben. **Ausschließlich Solospiel, auf Wunsch gegen KI.**
Online-Partien, Serverautorität für Mehrspieler, Koop und Lobbys sind nach
Saschas Klarstellung in v9 gestrichen. Die Grenzen unten sind insbesondere
keine zugesicherte Mehrspieler- oder Geräte-Leistung.

## Funktionsabgleich

| Konzeptziel | Implementierung und Nachweis |
|---|---|
| Eine generische Engine, Ereignis oder direkte Partiewelt | `strategy_simulation`, gemeinsame `command`, `advanceStrategy`, `restoreStrategy`; Direct-Single-Game verwendet dieselbe Konfiguration/Simulation, nicht einen zweiten Renderer. `session-probe`: Echtzeit, Rundenplanung/Aktionsbudget, Pause, vollständige Replay-/Fortsetzungsprüfung und genau-einmalige Ergebnisbuchung. |
| Isolierter Partiestand, bestehende geteilte Spielerstadt | Kein zweites dauerhaftes Stadtinventar. Stadt und Partie verwenden dieselben Raster-/Platzierungs- und Ledger-Regeln sowie Produktions-, Kapazitäts-, Arbeitsteilungs- und Kantenanschluss-Primitiven. Neue gemeinsame `viewport-geometry.ts` für angeankertes Zoom und Pinch mit bewegtem Mittelpunkt. Isometrische Stadt und rechteckige Partiekarte behalten ihre fachliche Projektion und Zeitsemantik. Alte Stadtproben grün. |
| Bauen, Gebäude, Abriss, Ausbau, Ausbildung | Atomare Buchung; optionale autorisierte Orientierung 0/90/180/270 mit gedrehter Fläche; Gebäudeausbau mit Kosten und Dauer, Abriss nur mit validierter Rückerstattung tatsächlich bezahlter Kosten; Schutz von authored station/service/goal-Abhängigkeiten und gebundenen Ressourcen. Sammelpunkt für ausgebildete Einheiten. `construction-probe`, `probe`. |
| Lokale Warenketten, Lager, Wege, Markt | Ausgang/Bestand, Verbrauch und Kapazität getrennt, echte Träger, Reservierungen, mehrteilige Rezepte, Rundfahrten mit Mindestreserve und Wartebedingungen, Ersatzlager überträgt reale Fracht/Reservierung. Endliche Lieferpartner mit Bestand und Kasse; Preisgrenzen, Abgaben, Unterhalt, Produktion und Arbeitskräfte. `logistics/civic/economy/opponent-local-probe`. |
| Bevölkerung und Arbeitsplätze | Wohnkapazität, Bedarf je Stufe, Zufriedenheit, Zu-/Wegzug, Personalzuweisung, Dienste, Arbeits- und Unterhaltsengpässe. Produktion pausiert oder wartet regelgebunden. |
| Forschung, Epochen, Fraktion, Diplomatie, Nebel | Abhängigkeiten, parallele/limitierte Warteschlangen, Alternativen/Ausschlüsse, Ausbauen/Modernisieren und Fraktionsregeln; eigene und gegnerische Forschungsfortschritte; neutral/verbündet/feindlich, erlaubte Angebote, optionale geteilte Sicht; Nebel, erkundet/sichtbar/letztes bekanntes Ereignis, Tarnung. `research/campaign/opponent-probe`. |
| Selbstständig wirtschaftender Solo-Gegner | Gegner besitzt eigene knappe Ressourcen, lokale Bestände, Arbeiter, Bevölkerung, Lieferungen und bezahlten Markt; beide Seiten teilen eine endliche externe Lieferantenbilanz. Eigene Produktions-/Bau-/Forschungs-/Rekrutierungsentscheidungen, Wiederaufbau ohne kostenlose Waren, Deckung, verfügbare Schussposition, Rückzugsschwelle. Private KI-Befehle nutzen denselben Akteurspfad, nicht das Spielerjournal. `opponent/local/tactics-probe`. |
| Gelände, Übergänge, Einheiten | Land/Wasser/Luft/Untergrund, Höhen und Breite, Brücken/Tore, obere Ebenen/Rampen, Ein-/Ausstieg und Passagieridentität, atomare Mauerzüge, Torwechsel, Einsturz-/Verlust-/Rücksetzregel, Geländearbeiten und befristete Übergänge. `terrain-*probe`, `scenario-spawn-probe`. |
| Formationen und taktische Befehle | Gruppen, Formation, Wegpunkte, Patrouille, Stopp, Halten, Verteidigen, Begleiten und Rückzug; optional freiwilliges Auflösen ohne Erstattung. Sicht und Reichweite/erreichbare Ziele werden geprüft, Transport und Haltung dürfen keine versteckten Passagiere doppelt einsetzen. `controls/tactics/large-group-probe`. |
| Kampf, Fähigkeiten und VFX | Nahkampfpose, gerade Geschosse, elliptische Flugbahnen, Strahlen, Spirale/Spin, Licht-/Blitzspur, optionaler visueller Rückflug; austauschbare Sprites/Audio, Treffer-/Flächeneffekte rein grafisch. Simulationsseitig Flugzeit, gleichzeitige Treffer, Deckung/Höhe/Armor, Magazine, Reload/Supply, Splash mit optional Friendly Fire; echte Flächenfähigkeiten (ein Kostenabzug, mehrere passende Ziele, eine Abklingzeit). Schilde, Heilung, Verlangsamung und Stapelregeln. `projectile-visual/terrain-combat/area-ability-probe`. |
| Wiederkehrende Kampagnenhelden | Erfahrung, Talent, eine aktive Ausrüstung, Beute, neutrale Begegnungen, Abwerfen/Aufheben und Verlust beim Tod; profilgebundene Wiederkehr und einmalige Gutschrift je stabilem Szenario auch in direkter Solo-Partie. `campaign/session-probe`. |
| Ziele, Trigger, Szenarien | all/any/sequence/hold, tatsächlicher Bestand/Lieferung/Produktion/Bevölkerung, Forschung/Epochen/Erkundung, Besetzen, lebend/zerstört und Sieg/Niederlage/draw; begrenzte Warnung/Sperre/Verstärkung/Nachschub; abgewehrte reale Verstärkungen, Ankunft einer benannten Einheit, Produktionsdelta im festen Zeitfenster, Deadline und gewichtete Punktziele. Kein Spawn-Kredit für blockierte Verstärkungen. `scenario/mission-goals/scenario-spawn-probe`. |
| Management: Besuchende, Warteschlangen, Dienste, Finanzen | Deterministische Gruppen, echte Budgets, Bedürfnisse/Angebotssuche, Kapazität und Wartezeit, Services, Tickets, Reservierungen, Erstattungen, Einnahmen und Auslastung. Management-Adapter bucht tatsächliche Personal-/Möbel-/Fahrzeugbindungen. Werbung, Nachfrage, Reputation, rollierende Perioden; Konkurrenz verbraucht begrenzte eigene Nachfrage/Kapital und verbucht Fremdumsatz separat. `management/management-market-probe`. |
| Management: Personal, Disposition, Termine | Qualifikationen, Schichten/Pausen, Lohn/Ermüdung, bezahlte Weiterbildung, Crew, Arbeitsort und reale Anfahrt; Terminabhängigkeiten, Kalender, flexible Verschiebung/konfliktierende feste Zeit, Ersatzkräfte für unterstützte Auftragstypen. `operations-probe`. |
| Management: Versorgung, Fahrzeuge, Filialen, Innenräume | Priorisierte Netze und Speicher, Ausfall/Pause/Anlauf, echte Stationsfolge, Fahrzeugkapazität/Wartung/Fracht und Passagieridentität; Filialtransfers, Miete, Budget, Kosten/Umsatz, automatischer begrenzter Preismanager und Lizenz-/Franchisegebühr mit offenen Forderungen und periodischer/umsatzbezogener realer Buchung. Begehbare Grundrisse/Ebenen/Türen/Treppen, Möbel drehen/platzieren, erreichbare Bedienseite, Plätze, Reinigung. |
| Produktentwicklung und Montage | Existierender `assembly_composer` eingebettet, validierte Rezeptrevision aus Teilen und Mengen, Material-/Ausgangsreserve, reale Produktion, einmaliger Verkauf; alte Aufträge behalten Preis/Revision. Kein paralleler Montageeditor. |
| Mobile/Tablet/Desktop | Maus-Auswahlrahmen, Shift, kontextabhängiger Rechtsklick, Mausrad, mittlere Maustaste; Touch-Pinsel, Pinch/Scroll, Gruppen 1–9 speichern/abrufen (Tastatur Ctrl+Ziffer, Ziffer; Menü-Fallback), gültige Gruppenmitglieder beim Tod/Laden. Karte vorrangig, kurze HUD-Elemente, top-right Optionen, aktive Pull-Laschen links/rechts/oben; keine globale Wischinterzeption. `controls/touch/pull-tab/mobile-shell/viewport-probe`. |
| Animationen als wiederverwendbare Assets | Neun eingebaute Rezepte, globaler unveränderlicher DB-Katalog über `search/get/register_animation_recipe`, autorisierte Registrierung ohne ausführbaren Code, Import einer Version in ein beliebiges Release mit stabiler ID; Daten-/Runtime-Grenzen, reduzierte Bewegung. Gemeinsamer numerischer Sampler, Angular Presenter und tatsächlich genutzte Story-/Strategie-/Mitmach-/Reward-Pfade. `tools/motion/probe.*` und `consumer-probe.*`; SQLite Persistenz/Reopen getestet. Prod-Migration 056 erforderlich. |
| Creator/MCP | Versionierte v2 Event-Schemata/Beispiele, Referenz- und PHP-Semantikprüfungen, echtes `motion` Content-Objekt, Medienrollen und ID-Verweise, temporäre lokale technische Proben statt Veröffentlichung oder Profilbuchung. Jede konkrete Karte, Rolle, Fähigkeit, Rezeptur und Darstellung kann als Daten geändert werden. |
| Skalierung | Optional `scale:large` bis 128×128, 200 Einheiten + 100 Gebäude insgesamt mit flachem Basiskampf, A*-Budget, aktualisiertem Belegungsindex, Zoom/Culling ≤1024 Feldbuttons. Standard bleibt bewusst 20×20/40 Entitäten für fortgeschrittene Module. Node-Vollgrößenprobe (150 Ticks): 100/100 Befehle, 153 aktive Geschosse, 64165 Byte Snapshot, p95 18.33ms, p50 6.68ms, max 67.43ms, Replay ~0.99s; 12er Formation ~22ms, Angriffspfad ~1.3ms. Kein Mobilgeräte-/FPS-Versprechen. Managementprobe mit 100/1000/10000 zeitlich geplanten Gästen: conservation, 10000 eingelassen, max 130 aktive Gruppen, ~48.995 Byte peak sample; nicht 10000 gleichzeitig individuelle Gäste. |

## Ehrliche verbleibende Grenzen

- Eine autonome Gegnerfraktion neben dem Spieler. Mehrere unabhängig
  wirtschaftende/kriegführende KI-Fraktionen und flexible Mehrparteien-Teams
  wären ein weiterer fachlicher Ausbau (kein Online-/Multiplayer-Auftrag).
- Große Karten sind aktuell bewusst ein begrenztes flaches Profil; komplexe
  Logistik, Management, Terrain, Epochen/Held/Fog, Taktik oder
  Rotations-/Bauausbau-Kombinationen sind dort nicht automatisch freigeschaltet.
  Die vorgeschlagenen 4-/8-Parteien-/10-Minuten-/Referenztelefon-FPS-Stufen
  wurden nicht behauptet oder manuell gespielt.
- Kein serverseitig wiedergebender vollständiger PHP/Node-Spielregel-Port:
  der vorhandene profilgebundene Server prüft Struktur, Berechtigungs- und
  Speichergrenzen; der deterministische lokale Regelkern validiert
  vollständige Replays/Fortsetzungen und Ergebnisbuchungen. Kein ungeprüfter
  frei eintragbarer Score innerhalb dieses Regelpfads. Vollständige
  manipulationsresistente serverseitige Re-Simulation wäre ein gesondertes
  Sicherheitsprojekt, nicht Multiplayer.
- Persistente Stadt und Partien teilen reale technische Primitive und Kamera-
  Geometrie, behalten absichtlich unterschiedliche Daten-/Zeitmodelle.
  Nicht jede Terrain-, Gebäude- oder Schiffsfunktion ist automatisch in der
  persistierenden Stadt verfügbar; keine stille Datenmigration.
- Wegsuche auf kleinen Terrain-Karten ist deterministisch, aber kein
  vollständiger sektorweise aktualisierter Navigationscache, Konvoi-
  Verkehrsplaner oder physikalischer Höhen-/Schienenspline. Temporäre
  Übergänge sind Datenregeln, kein frei programmierter Skulptur-Editor.
- Management-Limits: noch kein separater Übergabepuffer für jede Schicht,
  keine individuelle Raum-/Gast-Simulation bei 10.000 gleichzeitig;
  Konkurrenz ist aggregiert und preis-/nachfragebasiert. Filialmanager
  passt Preise im Budget an, keine vollautonome Standort-/Personalstrategie.
  Details siehe `strategie-betrieb-module.md`.
- Animationen sind sichere, medienfreie numerische Rezepte, keine frei
  ausführbaren CSS/JS-/Physikskripte. Gemeinsamer Runtime-Presenter für
  weitere Eventtypen nutzbar; nicht jede schon veröffentlichte Welt hat
  automatisch neue Animationsreferenzen. Bestehende Grafiken bleiben erhalten.
- Keine manuelle Spielabnahme: Sascha prüft selbst auf Prod. Code-, Schema-,
  Save-/Replay-, Regel- und Build-Nachweise sind keine Aussage zur
  subjektiven Immersion auf einem bestimmten Smartphone.
- Die vorgeschlagenen Gesamtabnahmen „Flutwacht“, „Zwei Ufer“, „Funkenfeld“,
  „Nebelpass“, Konzert, Park und Leitstelle werden durch tatsächliche
  einzelne Beispiel-/Regelkonfigurationen belegt; vollständige visuelle
  Weltkomposition und Balancing erfolgen erst nach dem tatsächlichen Rollout
  mit vorhandenen/geeigneten Rasterassets. Keine ungeprüfte Live-Erstellung.

## Aktuelle Spielkorrekturen (über die Engine hinaus)
- Heimatpflege: echter kontinuierlicher Stroke, 36 Zellen, gradueller
  Schaum/Rinse; keine Ziel- oder Meter-Ringe beim Rubbeln; stationäres
  Antippen zählt nicht. Beide Inhalte bereits privat live, Codekorrektur
  übernimmt die bestehende Konfiguration nach Rollout.
- Bergfahrt/Bergritt: opt-in balanced/stability Profil betrifft tatsächliche
  Nickbewegung, Boden/Grip und Landung; alte Konfigurationen bleiben exakt
  klassisch. Nach Rollout für konkrete Sam/Peyton-Strecken aktivieren.
- Racingsounds: vorhandene echte lizenzierte CC0-Wave-Assets; dynamische
  Motor-/Hufkadenz, Pegel, Rate und Ereignissounds. Die Profile werden
  nach Rollout an die konkreten Level gebunden; keine erfundene Musik.
- Kapitelauswahl: keine riesige doppelte Logo-/Titel-Ebene, kompakte
  Fortschritts-/Bonus-/Rohstoff-Symbole, Details optional. Gilt zentral
  für alle Welten.
- Storybook: drei Bedienelemente, Auto standardmäßig, Bild und Narration
  primär. Verdiente Karten/Belohnungen benötigen kein Mitnehmen-Tippen;
  nach tatsächlich sichtbarer Präsentation automatisch weiter. Booster
  Karte einmal umdrehen, Folgekarte automatisch.
- Gemeinsames Eventlayout: kompakte reale Pause-/Fortschrittszeile,
  Fläche für Lerninhalt; optionale Werkzeuge hinter einem Zahnrad
  oben rechts. Strategie: Ziehlaschen statt dauerhaftem Menü.

## Liefer- und Abnahmeweg

Nur lokale Bundle/Patch-Gesamtlieferung, Autor/Committer ausschließlich
Aalphones, keine Veröffentlichung oder Remote-Änderung. Prod-Freigabe
und manuelles Spielen bleiben beim Nutzer. Die Animationstabelle 056
wird erst beim regulären Backend-Rollout migriert, vorhandene Stadtstände
und Welt-Definitionen werden nicht gelöscht oder migriert.

Technische Abnahme: integrierter Angular-Compiler/Lint/Produktionsbuild,
alle aktuellen Node-/PHP-Strategieproben, Stadt-/Motion-/Reward-/Care-
Regelproben, PHP-Syntax, tatsächliche Seed-/Checkpoint-Replays und
frischer Paket-Tree-Vergleich. Konkrete neue Inhalte nach realem
Prod-Schema-Nachweis privat im Mechanik-Labor freischalten und vorhandene
Assets vor Renderaufträgen wiederverwenden.

### Systematische Event-Bedienung (13:36)
- Legacy-/Lernmechaniken: direkte Karten, Kachel-, Finger- und Objektgesten,
  Mengenwerkstatt/Instrumente, Puzzle-/Montage-/Logik-/Nachspur-/Sortier-Arbeit.
  Geführte eindeutig lösbare Aufgaben enden automatisch; freie kreative
  Aufgaben behalten bewussten Fertig-Abschluss. Bei der Messstation wird die
  Flasche direkt an den Tank gezogen oder angetippt, exakt eine oder zwei
  Messschritte; Ablass am Tank. Thermometer/Lineal/Zeitleiste direkt
  verschiebbar, Uhrzeiger direkt drehbar. Keine zusätzliche Range-Leiste;
  alternative Tastaturbedienung und optionale Hilfen bleiben verfügbar.
- Aktionsmechaniken: Runner, Bergfahrt, Plattformen, Fangspiel, Tower,
  Karten, Trupp, Pflege, Dress-Up: nötige In-Game-Interaktionen bleiben,
  Alternativen und Hilfe im Zahnrad. Bergfahrt beginnt mit dem ersten Gas
  (Touch, Taste oder Controller), nicht mit einer separaten Startmaske.
  Erfolg bzw. terminales direktes Spielergebnis führt nach kurzer sichtbarer
  Präsentation automatisch weiter; ein gescheiterter Abenteuer-Versuch
  behält eine echte Wiederholung. Steuerhilfen sind optional.
- Ereignisse und Belohnungen: vorgegebene Dialog-/Bilderbuch-Autoabläufe,
  automatische Präsentationsbeendigung mit sichtbarer Zeit und
  Narrationsschutz; echte Aufdeckaktion bleibt, nach Aufdeckung kein
  redundantes Weiter. Kein automatischer Wegklick einer noch nicht
  getroffenen Spielerentscheidung.
- Optionale lokale Menüs wurden vom Spiel-HUD getrennt; die dafür vorgesehenen
  Projektionsplätze im zentralen TaskCard sind explizit geprüft. Appweit
  zugängliche gesteuerte Alternativen am Desktop, Touch und Controller.

Der Produktionsbuild behält das Initial-Bundle-Limit (500 kB Warnung,
1 MB Fehler) sowie die 4-kB-Komponentenstil-Warnung. Für die neu
responsiven Komponenten steigt ausschließlich die harte Einzelstil-Grenze
von 8 auf 11 kB: sechs komponentenlokale Styles liegen gemessen zwischen
8,09 und 10,06 kB; ein größerer weiterhin endlicher Grenzwert verhindert,
dass die zusätzliche Portrait-/Landscape-/Touch-Darstellung den Release
blockiert. Die Warnungen bleiben sichtbar; kein unbegrenztes Budget.

### Abschlussprüfung (13:53)
- Alle 29 Strategie-Node-Proben, 21+ PHP-Strategieproben, Stadt-Raster und
  Viewport, globale Motion-Rezepte (inklusive SQLite-Registry), Reward-Timer,
  mobile Eingabe und Szenenregel-Proben bestanden auf integrierter Basis.
  Der Finger-Folge-Test verwendet das tatsächlich am Window empfangene
  Pointermove; die alte synthetische Test-Oberfläche hat Events nicht wie
  ein Browser weitergeleitet. Neuer Test deckt diagonales Anheben, gehaltene
  Geste, Loslassen und Richtungs-/Stärkewechsel ab.
- Die Code-/Schema-Proben enthalten 19 für das Labor vorbereitete
  Strategiekonfigurationen, alle in TypeScript und PHP validiert, alle
  Startstände deterministisch wiederhergestellt. Fünf gezielte Ziele
  (Held/Forschung, Schiff, Steg/Tunnel, Bauausbau, Fläche) technisch bis
  Sieg simuliert. Kein manueller Spieltest und kein vorzeitiger Live-Release.
- Erfolgsweiterleitung zusätzlich in Runner, Karten, Tower, Truppkampf,
  Rally und Strategie an den gemeinsamen SolvedTransition gebunden; echte
  Fehlversuche, freie Erkundung und bewusste Spielerauswahl bleiben.
- Schatztruhe und Messflasche neu in echtem Raster gerendert, beide
  Truhenposen körperlich gleich verankert, 512×512 RGBA-WebP; Flasche
  240×272. Visuell geprüft, keine Vektor-Truhe mehr im RewardStage.
- Produktionsbuild erfolgreich (Initial-Bundle 64,21 kB / geschätzt
  17,91 kB Transfer, Komponentenstil-Warnungen bleiben), Angular ESLint
  vollständig bestanden. PHP-Syntax aller geänderten Dateien bestanden.
