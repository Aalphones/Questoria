# Strategie-/Stadt-Paket – Abnahme gegen Konzept V13
30.12.2026 · Solo, keine Multiplayer-Infrastruktur. Aktive Konzeptfassung
V13 in Questoria (14030d52f746e0414e4e886ffd5890f9). Dieses Dokument beschreibt
die tatsächlich in diesem Paket enthaltenen Regeln und technischen Nachweise.
Live- und Geräteabnahme bleiben bis zum regulären Rollout offen.

## Die Restpunkte aus V10–V13

| Anforderung | Tatsächliche Umsetzung |
|---|---|
| Zwei bis acht autonome Soloparteien | `strategy-core/factions.ts`: selbstständige KI mit eigenen Beständen, Bau, Produktion, Rekrutierung, Forschung, Epochen, lokalen Waren-/Personalrouten und begrenztem gemeinsamen externem Markt. Paarweise Diplomatie, Teams, Kampf zwischen KI-Fraktionen, getrennte Sicht und Erkundung. |
| Komplexe Großkarte | 128×128, bis zu 200 Einheiten und 100 Gebäude. Terrain, Höhen, Brücken/Tore, Wälle, formationsfähige Bewegung, lokale Logistik, Aufklärung, Entwicklung, Taktik, Szenarien und Mehrparteienprofile sind gemeinsam zulässig, soweit ihre Datenabhängigkeiten passen. Management/Operations bleiben bewusst separate Kleinprofilmodule; kein künstlicher Mix aller Module. |
| Navigation/Verkehr | `complex-navigation.ts`: geteilte Distanzfelder und statisches Topologie-Caching, lokale Wiederverwendung gültiger Felder nach Änderung, Breiten-/Richtungsregeln, ausgeglichene Gegenrichtung an Engstellen, gemeinsame Formationsauflösung, Linien-/Brückenübergänge und tatsächliche Kollisionen. Dies ist die implementierte Cache-Architektur (keine Behauptung einer separaten sektorbasierten Engine). |
| Performance/Solo-Last | Identisches 128²-Profil, 200/100, 4 Parteien p95 8,02 ms und 8 Parteien p95 10,49 ms über je 200 Ticks, exakte Baseline-/Cachezustände und Replay. Tatsächlicher 12.000-Tick-Lauf (10 simulierte Minuten) mit 4 Parteien p95 21,749 ms, max 202,03 ms, am Ende 200 Einheiten/84 Gebäude, 63.375 Byte, TS/PHP-Save und vollständiger deterministischer 12.000-Tick-Replay identisch (57,602 s Wiederherstellung). Keine Zieltelefon-/Desktop-Render-FPS gemessen; kein künstliches Echtzeit-/FPS-Versprechen. |
| Management-Skalierung | 100, 1.000, 10.000 gleichzeitig zugelassene Gäste mit maximal 160 gleichzeitig detaillierten Gruppen und konservierten anonymen Kohorten, tatsächlicher späterer Übergang in Einzelgruppen, feste Identitäten für aktive Tickets und Aufträge. Getrennte Schalter, Prioritäten, Reservierungen, Alternativen, Preis/Ambiente, Vorschau/Statistik; zwei 12er-Bahnfahrten mit 25 Gästen lassen exakt einen Gast zurück; keine verwaiste Reservierung. |
| Betrieb, Personal und Filialen | Reale überlappende Schichtübergabe und Eskalation, Arbeits-/Material-/Budgetbindung; Kalender-Vorlauf, Reservierung, Verschiebung und Vorkommen; exklusive Bahnsegmente, Kurven-Spline als Darstellung, Zugverbände mit Waggon-/Frachtbelegung und Räumzeit; tatsächliche automatische bewachte Filialpolitik für Personalwechsel, Waren-/Lieferaufträge und budgetierte externe Beschaffung. |
| Kampf und Ereignisse | Gemeinsame deterministische Zeit-/Wellen-/Effekt-Primitiven mit Lane Defense (eigene freie bzw. Bahnbewegung), tatsächliche Wetterverlangsamung, Brandschäden und Ausfälle mit Warnung/Entwarnung. Unterbrechbare verzögerte Einzelziel-Fähigkeiten und automatischer Einsatz; Flächenfähigkeiten bleiben der bereits implementierte direkte Wirkmechanismus. Animationsdaten ändern keine Simulation. |
| Persistenz | Migration **058** (057 ist bereits durch die neue persönliche-Aufgabensatz-Migration belegt) speichert große Strategiepayloads getrennt, zwei Slots (Mission/Direktpartie), pro Profil/Welt/Revision. CAS, atomarer Bezug und Payload, Integritätsdigest, vorherige gültige Generation, lokale Journalfortsetzung, serverseitig getrennte 256-KiB-Basisgrenze. Lokale vollständige deterministische TS-Regelprüfung wie in V12 verlangt; keine zweite autoritative Re-Simulation/kein weiterer Server. 296.717-Byte echter TS-Spielstand mit Basisanteil über alter Wire-Grenze, exakte Hydration, ungültige oder fremde Referenz, Grenzen und Digest-Probe bestanden. SQL auf MariaDB 11.8.9 InnoDB im isolierten Bootstrap mit 200-kB-Payload, altem Revisionskonflikt, Rollback und Fremdschlüssel-/Profilisolation getestet; kein Netzwerk-Socket im CI-Container möglich, deshalb keine Produktions-DB behauptet. |
| MCP/Creator | Versionierte Schema-/Semantikprüfungen, autorisierte technische `strategy_probe`-Vorschau mit bis zu 32 Befehlen/600 Ticks auf demselben TS-Simulator, echte abgewiesene Befehle und deterministisches Ergebnis, ohne Profiländerung oder Belohnung. Optionale inkompatible Module geprüft. Neun neue kurze Labor-Fixtures ergänzen die zuvor 19 live aktivierten; sie verwenden dieselbe Engine (kein Sondercode pro Welt). |
| Gemeinsame Stadtstrategie | Eine gemeinsame technische Basis statt kopierter Regeln: `strategy-core/grid.ts`, `ledger.ts`, `economic-primitives.ts`, `housing.ts`, Geometry/Construction/VFX/Motion, `viewport-geometry.ts` und `grid-paint.ts`; gemeinsame UI-PullTab-Direktive/Disclosure und gleichwertige Gesten. Stadt behält ihren bestehenden profilgebundenen gespeicherten Zustand und den realzeitbasierten Journal-Adapter, Strategie den isolierten Simulations-/Rundenstand. Unterschiedliche Zeit-/Weltregeln sind Daten-/API-Adapter, keine zweite dauerhafte Stadt. |
| Einfacher Städtebau | Gemeinsamer Bewohnerpool, kompatible Wohnarchetypen im gemeinsamen Baukatalog, vorhandene Gebäude/Skills/Inventar/Preise unverändert. Nur Produktions- und Weltsondergebäude weltbezogen, keine Umbenennung gebuchter Instanzen. Automatisch zulässige Erstwahl einfacher Produktionsrezepte, kein Zwang zur manuellen Personalverwaltung; eine Sammelaktion nutzt die tatsächlich gültigen Füllstände und Kapazitäten in berechtigten Welten. Keine ungefragte Namensnarration; optionales Vorlesen bleibt. Karte im Mittelpunkt, gleiche einziehbare Laschen wie Strategie, Details nur bei Bedarf. |
| Rasterpinsel | Gemeinsame geometrische Rasterinterpolation, Fußabdrücke, stabile Deduplizierung, kumulative Vorschau mit realen Kosten/Limit/Belegung, bis 32 Objekte pro Batch. Strategy: Bau/Rückbau als echte einzelne atomare Befehle im Replay, Runde/Kosten/Kollisionen geprüft; Stadt: Bau, Einlagern, Abriss pro Eigentümer-Welt mit derselben transaktionalen Batch-Funktion und bestehenden Journal-/Wirtschaftsprüfungen. Weltübergreifende Stadt-Batches verwenden getrennte bestehende Profiljournale; bei Revisionkonflikt wird der noch nicht gespeicherte Teil nicht ausgeführt und die UI meldet bereits erfolgte Änderungen. Abriss erst nach ausdrücklicher visueller Bestätigung. Mouse/Touch/Pinch/Cancellation, Tastatur und geschützte Gebäude geprüft. |

## Zusätzliche Korrekturen

- Bergfahrt: neues optionales Profil `forgiving`, bestehende Profile und
  Strecken erhalten. Gedämpfte Nickbewegungen, sanftere Landungen, bei
  Gaslösung in der Luft Rückkehr zur kontrollierten Fahrt. Auf exakt den
  beiden veröffentlichten Strecken 32 vorausschauende, 6 sichtbare
  Gaslösungs- und 18 verzögerte (100–300 ms) Eingabeproben erfolgreich.
  Dauervollgas führt weiterhin zu echtem Kippen; flache Strecke bleibt
  zuverlässig. Aus laufender Distanzfahrt neu beginnen; Münz-IDs und
  bereits verbuchte Einnahmen bleiben eindeutig, keine Doppelgutschrift.
- Nachtatelier Socken: Originalbilder existieren und waren allein durch
  die Vorlesemodus-Abfrage versteckt. Bilder auch in normalem Modus,
  gleichmäßiges 2×2-Raster für vier Antworten, kompakte Text-only-Kacheln.
- Globales Trophäenzimmer: gleichrangige Navigation neben der Stadt.
  Wiederverwendbare Rezepte `builtin_card_foil` und
  `builtin_card_foil_idle`: sichtbare automatisch ablaufende Kartenneigung
  und wandernder Glanz, Pointerreaktion, reduzierte Bewegung. Eigene
  Kartenbilder werden nicht verändert. Umsetzung an der tatsächlich
  betrachteten offiziellen Lorcana-Referenz orientiert, kein fremdes Asset.
- Sortieren: `presentation:'scene'` für vollständige Bildzuordnung mit
  echten freien Objektsprites und Zielbehältern. Zugriff per Drag/Touch,
  Eingabe-/Erfolgsfeedback direkt, stabile Slots, keine unnötigen weißen
  Rahmen. Ältere textbasierte Lernaufgaben behalten notwendige Texte.
- Lernwerkzeuge: weltbezogen austauschbares `ui_skin` in Zahlenstrahl,
  Messinstrument und Eingabe, optionaler wiederverwendbarer `wood`-Preset
  mit echtem illustriertem Holz und Taste; Standard nicht Holz. Eigene
  Rasterflächen, einzelne Tasten oder mehrere stabile Varianten,
  dynamische und zugängliche echte Eingabezeichen. Keine neue Datei pro
  Zahl oder pro Level, neutrale Alternative und reduzierte Bewegung.

## Labor nach tatsächlichem Rollout

Bestehende 84 Missionen/12 Kapitel bleiben erhalten. Neun weitere
`tools/strategy/labor/rest-fixtures.json` in vorhandenen Kapiteln:
Vier Siedlungen (20 s), 25 Gäste/Parkbahn (8 s), Personalwechsel (13 s),
Bahnzug (12 s), Filialmanager (7 s), Kalender (18 s), Unwetter (18 s),
Kraftaufladung (11 s), Großkarte/Engstelle (11 s).
Konfigurationen, Start/Ende und alle neun konkreten Gewinnabläufe im
integrierten TS-/PHP-Regelkern geprüft, reale Medien bei der privaten
Veröffentlichung gezielt ergänzen. Die zwei Gelände-Cover aus vorheriger
Veröffentlichung werden nach Bugfix wiederhergestellt.
Vorhandene vier Bergfahrt-Profile auf forgiving umschalten; drei RC-Level
erhalten geprüfte echte Fahrzeugsprites; Hill-Lab erhält passenden
Rasterhintergrund. Müllsortieren wird mit zwei tatsächlichen Tonnen, vier
Abfallobjekten, einem echten Hintergrund und Szene-Option gezeigt.
Zahlenstrahl/Lineal/Nummernschloss demonstrieren unterschiedliche
wiederverwendbare, thematisch zugewiesene Lernskins. Keine neue
Spielmechanik-Familie für dieselbe Optik; keine separate Renderer-Engine.
Bestehende Missions-/Belohnungs-IDs soweit möglich beibehalten.

## Freigabe

Nur technisches Paket an Betreiber, keine Remote-Pushes oder automatischer
Code-Rollout. Er prüft das Spiel selbst auf Prod. Vor Freigabe tatsächliches
Remote-Master, Bundle-/Patch-Tree, Git-Identitäten, vollständige
Komponenten-/Regel-/Build-Checks, Migrationen und Ressourcenlimits prüfen.
Die technische Abnahme belegt keine subjektive Immersion oder FPS auf
einem bestimmten persönlichen Gerät. Konzept erst nach nachgewiesenem
regulärem Prod-Rollout und Aktivierung der vorbereiteten Inhalte schließen.

## Ergänzungen des Auftragsabgleichs

- Medienbibliothek: kontoübergreifend berechtigte Suche, eigene Welten
  zusammen durchsuchen, mehrsprachige Stichwörter, tolerante Suche und
  Wildcards; Metadaten bei Erzeugung/Upload sowie nachträglich ergänzen.
  Eigene freigegebene Medien per Identität und Dateiverknüpfung wiederverwenden;
  Rechte bleiben erhalten. Keine unkontrollierte Fremdmedienübernahme.
- Runner: wiederverwendbare deterministische, begrenzte Intro-/Body-/Recovery-/
  Finish-Abschnitte; erreichbare Übergänge und Alternativen geprüft. Drei echte
  Spielabläufe, Kompilierung PHP/TS und exakte Wiederaufnahme geprüft.
- Worker 1.1.3: fertig gerenderte Bytes vor Upload lokal privat und begrenzt
  sichern, bei neuem Lease und identischer Eingabe ohne Comfy-Neurendern
  zustellen; Hash, Ablauf, Höchstgröße und bereinigte Fehlerdiagnosen getestet.
- MCP Sammelupload: zehn Vorbereitungen und zehn Abschlüsse in je einem
  Aufruf im Dispatcher-Probe, Teilfehler und Einzelaufruf erhalten; fehlenden
  DraftError-Import behoben. Alle fünf erlaubten Strategie-Probe-Befehlsformen
  werden vom Registry-Eingabevertrag berücksichtigt.
- Stadtboden: bereits in Master korrigierte Texturauswahl zusätzlich mit
  gezieltem Reihenfolge-/Hash-Test belegt.
- Separate Vorschlagsvorhaben nicht mit diesem Abschluss verwechseln:
  adaptive Lernprofile, persönliche Aufgaben, Living 3D, Alpine Run,
  Tagesaufgaben und weitere Welten bleiben eigenständige Produktvorhaben.
  Werkstatt-Produktionsübergabe innerhalb einer Strategiepartie vorhanden;
  eigenständiger missionsübergreifender Montageprojekttransfer bleibt ein
  gesonderter Auftrag, keine Vorbedingung der vereinbarten Solo-Engine.
