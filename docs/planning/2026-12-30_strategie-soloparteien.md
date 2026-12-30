# Echte Soloparteien

Optional `factions` mit bis zu acht eigenen IDs (`player`, `enemy`, `ai2` bis `ai7`). Der Spieler ist der einzige menschliche Teilnehmer; keine Netzpartie. Jede KI besitzt eigene Ressourcen, echte Gebäude, Ausbildungswarteschlangen, Produktionsvorgänge, Profilprioritäten, Entwicklungszustand und bei gewählter Logistik eigene Lager, Transporter, Reservierungen, Einwohner und Arbeitskräfte. Alle KI-Aktionen gehen über die gemeinsame Befehlsvalidierung; nur menschliche Befehle werden aufgezeichnet. Inter-AI-Kampf verwendet tatsächliche paarweise Beziehungen, keine Sammelgegnerfraktion. Sicht und Bündnissicht sind pro Partei berechnet, kartierte Zellen dauerhaft in kompakter Bitmaske gespeichert; KI erkundet tatsächlich unbekannte erreichbare Felder. Optionaler Sichtlinienblock durch Gelände. Farbbadges und die bestehende kompakte Diplomatieansicht zeigen die Partei.

Team bestimmt die Grundbeziehung; explizite symmetrische Paare überschreiben sie. Eine KI akzeptiert nur ihre konfigurierten `accepts`-Beziehungen. Ein Pakt beendet ausstehende beiderseitige Projektile; ursprüngliche defeat-Zielfraktionen müssen trotzdem ausgeschaltet werden. Neutrale anfängliche Parteien zählen nicht als Siegziel. Forschung verwendet die bestehende Kosten-/Queue-/Freischaltlogik mit eigener Epoche. Bei Logistik muss jede KI ein eigenes `profile.local` haben; alle handeln mit genau einem endlichen gemeinsamen Händlerbestand.

Technische Probes: 4 und 8 Parteien, echte Produktion und Ausbildung, sichtbare inter-AI-Angriffe, paarweise Diplomatie, eigene Forschungswege, getrennte lokale Vorräte und tatsächliche Arbeiter, vier Brotverkäufe und genau ein Wasserkauf aus demselben begrenzten Händlerlager, Replay und Manipulationsabweisung, PHP Schema und Checkpoint. Keine manuelle Spielabnahme oder Veröffentlichung. Labor: 4-Parteien-Bestandssieg nach 20s.

Grenzen: keine Online-/Multiplayer-Simulation. Szenariogruppen, Ziele/Verstärkung pro Partei, Rundenfluss sowie Gelände/Taktik werden im Mehrparteienprofil durch gemeinsame Regeln unterstützt. Management/Operations bleiben in dieser Kombination explizit ausgeschlossen. Die separate binäre Entwicklungssicht, -diplomatie, Stealth und Kampagne werden durch individuelle Parteienbeziehungen/Sicht ersetzt oder für diese Kombination ausgeschlossen. Großkarte: 128×128, 200 Einheiten, 100 Gebäude, unabhängige Sicht, 4 und 8 Parteien, 80 tatsächliche Ticks und exakter Replay: p95 34,70/21,98 ms, Max. 95,42/51,00 ms, Checkpoints 55.884/72.922 Bytes auf Dot-Cloud. Kein Referenztelefon/FPS-Nachweis, kein zehnminütiger Dauertest. Faire zeitversetzte KI-Planung verarbeitet auf großer Karte pro Tick höchstens einen fälligen Bot, verteilt Auswahl rotierend auf je sechs Einheiten. Komplexe große Kombinationen erfordern die gesondert integrierten Modulgrenzen. Kein garantierter optimaler KI-Planer.

## Gemessene Optimierung: gemeinsame Geländefelder und inkrementelle Sicht

Node-CPU-Sampling (8.076 Samples, ursprünglicher Cloud-Host, identische echte 128×128-Karte, 200 Einheiten und 100 Gebäude, vier/acht Parteien, 200 Ticks plus Replay) zeigte vor der Cache-Optimierung inklusive CPU-Zeit: KI-Befehlsvalidierung über complexRoute rund 29 %, erneute Graphaufbereitung rund 26 %, Update der Erkundungsbitmasken rund 16 %, Sichtzellen rund 12 %. Diese inklusiven Anteile überlappen sich und dürfen nicht addiert werden.

Korrekturen ohne reduzierte KI-Aktivität oder vereinfachte Navigation:
- Unveränderliche Akteursprojektionen verwenden denselben physischen Geländekern und die vorhandenen begrenzten Geländefeld-Caches. Kosten, Eigentum und Akteurszustände bleiben getrennt.
- Sichtradien werden exakt pro Seite und Zellüberdeckung inkrementell gepflegt; Änderungen der Einheit, Position, Sichtweite, Seite oder des Transportstatus sowie Wiederherstellung älterer Spielstände werden abgeglichen. Bündnissicht wird weiterhin aus den aktuellen Beziehungen berechnet. Bei blockierten Sichtlinien bleibt die vollständige Strahlprüfung erhalten.
- Erkundungsbitmasken verändern nur neu aufgedeckte Bytes; ansonsten bleibt der unveränderte String erhalten. Keine Änderung des Speicherformats, keine zusätzlich serialisierten Caches.
- Tatsächliche Sichtzellen wurden gegen Einzelabfragen geprüft, inklusive Wechsel der Seite, Bewegung, Tod, Spawn, Transport, Diplomatie, Rücksprung und Sichtlinienblock. Alte und neue Spielstände waren über 240 aktive Kampfticks mit 142 beobachteten Projektilen sowie in den vier-/acht-Parteien-Großkartenproben exakt gleich.

Vergleich auf demselben wiederhergestellten Cloud-Host, gleiche 128×128-Geländekarte, 200 Einheiten/100 Gebäude, 200 Ticks, exaktes Replay und gleiche Checkpointbytes:

| Parteien | p95 vorher | p95 nachher | Maximum nachher | Checkpoint |
|---|---:|---:|---:|---:|
| 4 | 33,48 ms | 8,02 ms | 42,43 ms | 61.719 B |
| 8 | 38,47 ms | 10,49 ms | 45,04 ms | 78.912 B |

Optimierter Dauertest mit vier unabhängigen Parteien, initial 200 Einheiten/100 Gebäude, **12.000 aktive Simulationstakte (10 simulierte Minuten)**: 200 Einheiten, 84 Gebäude im Endzustand, 63.375 Byte Checkpoint, p95 21,75 ms, Maximum 202,03 ms trotz gleichzeitig laufender Compiler-/Lint-/Probe-Arbeit. Echtes Gelände, Bewegung und Kampf, keine reduzierte Testbesetzung. PHP-Schema und Checkpoint sowie TS-Strukturprüfung bestanden. Der vorherige lange Test auf anderem Host unter paralleler Last hatte p95 93,19 ms und identische Endanzahl/Checkpointgröße; der direkte Same-Host-Vergleich oben ist belastbarer als ein Hostwechsel-Vergleich.

Reproduzierbar:
```sh
node tools/strategy/faction-cache-probe.cjs
node tools/strategy/factions-probe.cjs
STRATEGY_STRESS_TERRAIN=1 STRATEGY_STRESS_TICKS=200 node tools/strategy/factions-large-probe.cjs
STRATEGY_STRESS_PARTIES=4 STRATEGY_STRESS_TERRAIN=1 STRATEGY_STRESS_TICKS=12000 STRATEGY_STRESS_REPLAY=1 node tools/strategy/factions-large-probe.cjs
```

Diese Messungen belegen Simulations-Taktzeiten in der Cloud, keine Bildrate auf einem Referenztelefon. Einzelne lange Takte können weiterhin über 50 ms liegen; keine zugesicherte Geräte-FPS.
