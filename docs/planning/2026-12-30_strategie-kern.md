# Strategie: erste Echtzeit-Ausbaustufe (Konzept v7, Lieferstufe 2)

## Was tatsächlich implementiert wird

* Gemeinsame reine Rastergeometrie (Grundflächen, Überschneidung, freie Zellen, Platzierungsfehler) und atomare Kostenbuchung für vorhandene Stadt und Strategie. Alte Stadtstände behalten ihren Zustand und ihre Welt-ID; kein Datenbankschema wird geändert. Frontend-Stadtregeln importieren diese Funktionen direkt, PHP-Autorenprüfung nutzt die vorhandene CityGrid-Klasse.
* Gemeinsame Zeiger-Gesten aus der Stadt für Zoomen, Schieben und Tippen; BoardNavigation für Tastatur/Standard-Controller. Die Strategie erhält eine eigene Karte und isolierten Ressourcenbestand; keine zweite dauerhafte Stadt.
* Versioniertes Szenario mit konfigurierbaren Ressourcen, Bauflächen, Bau-/Produktions-/Ausbildungszeiten, Einheiten, gegnerischer Wegbewegung, Projektilflugzeiten, gleichzeitig verrechneten Treffern, Sieg und Niederlage. Keine festen Welt- oder Gebäudenamen. Zwei Start-Szenarien in den technischen Proben zeigen friedliche Vorratswirtschaft und Verteidigung.
* Fester Tick 50 ms; fünf Schritte werden vor sichtbarer Darstellung in einem dauerhaften lokalen Journalzug gesichert. Rendering bewegt Figuren unabhängig von den Regeln; keine nachgeholte Offline-Zeit. Durch Hintergrundwechsel ist die Partie pausiert. Fortsetzen beginnt bewusst per Eingabe. Servertransport im vorhandenen Save-Journal wird bei laufenden Ticks gedrosselt, bei Befehlen/Ende/Pause synchronisiert. Die Transaktionssperre schützt gegen konkurrierende Tabs. Ein Speicherfehler hält die Bühne an, zeigt den letzten sicheren Stand und erlaubt Wiederholung. Kamera/Auswahl werden im Checkpoint mitgeführt.
* Das Checkpoint-Format enthält Regelversionsnummer, Tick, Entitäten, Restzeiten, Projektile, Buchungen und geordnete Befehle. Beim Fortsetzen und vor dem Weitergehen im Missionsreducer wird das Ergebnis gegen dasselbe Regelwerk rekonstruiert. Manipulierte oder inkompatible Snapshots werden nicht überschrieben.
* Autorenweg: get_capabilities, get_schema(strategy_simulation, 2), upsert_mission, vorhandene private Release-Pipeline. Authoring prüft Referenzen, Grundflächen, Kosten, Hauptziel und Siegbedingung. Die Illustrationen bleiben austauschbar; passende Assets zuerst suchen.
* Das erste UI ist eine bildschirmfüllende Karte mit kompakten Symbol-/Zahlen-HUD, eigenem Bau-Dock für Desktop/Querformat sowie unteren Aktionen im Hochformat, großer Auswahl, Zoom und einem einzigen Pausenknopf. Die Spielregeln sind von der Darstellung getrennt.

## Grenzen dieser ersten Stufe (nicht als abgeschlossenes Strategie-Gesamtprodukt melden)

Nachfolgende Ausbaustufe: [Forschung und Tech-Tree](2026-12-30_strategie-forschung.md). Die damalige Forschungslücke ist damit geschlossen.

20 × 20 Felder, 40 aktive Entitäten, 128 Befehle, maximal fünf Minuten. Keine Gebäudeketten oder physischer Transport, Epochen/Forschung, Wasser-/Luftnavigation, eigentliche Belagerung, turn-based, Diplomatie, Mehrspieler, Innenräume, Personal-/Besucher-/Unternehmensmodule. Keine automatische Vergabe aus Partiebestand. Die Wiederholung im Client schützt die reguläre Missionsführung, ist **keine** serverautoritative Ergebnisprüfung; belohnte kompetitive oder frei konfigurierbare strategische Ergebnisvergabe bleibt gesondert offen. Kein neuer Welttyp für vollständige Strategiepartien in diesem Slice.

## Prüfung vor Rollout

node tools/strategy/probe.cjs; php tools/strategy/probe.php; node tools/city/probe.cjs; php tools/city/check-cases.php; Angular Produktionsbuild und Lint. Keine Spieltests auf Prod durch Dot. Sascha rollt aus; erst nach nachweisbarem Schema-Rollout wird das Labor mit einer kurzen privaten Strategiepartie ergänzt.
