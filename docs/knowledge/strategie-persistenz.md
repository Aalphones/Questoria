# Strategie: Spielstände und Gerätewechsel

Solo-Partien werden in TypeScript simuliert und beim Wiederaufnehmen gegen die
zugehörige Inhaltsfassung und die gespeicherte Befehlshistorie geprüft.
Es gibt bewusst keine zweite Simulation in PHP und keinen Multiplayer-Dienst.
Ein Ergebnis und die zugehörigen Fortschritts-/Belohnungsänderungen gehören
weiterhin in dasselbe revisionsgebundene Speicherpaket.

Große Strategie-Zwischenstände werden von Migration 057 transparent in zwei
optionalen, an Profil, Welt, Revision und Slot gebundenen Datensätzen gespeichert:
`run` (Abenteuerpartie) und `match` (Direktpartie). Je Slot gilt das bisherige
Strategie-Limit (220000 Bytes bzw. 180000 für den großen Basismodus); für den
übrigen Welt- und Fortschrittsstand bleiben 256 KiB. Der HTTP-Transport bleibt
kompatibel und ist auf 1 MiB begrenzt. Ältere eingebettete Partiestände bleiben
lesbar; beim nächsten Speichern werden sie automatisch ausgelagert.

Die bisherige Compare-and-swap-Revision sperrt den Datensatz; Hauptstand und
Spielstand-Datensätze werden in derselben InnoDB-Transaktion geschrieben.
Beim Lesen werden alle drei Datensätze in einer Abfrage gelesen. Die Prüfsumme
deckt Speicherbeschädigung auf, ist **kein** serverseitiger Anti-Cheat-Beweis.
Ein fehlender oder beschädigter Datensatz wird nicht stillschweigend geleert.
Es verbleiben höchstens die aktuelle und unmittelbar vorherige Revision;
ein expliziter Reset der Generation entfernt die alten ausgelagerten Stände.

Auf einem zweiten Gerät ist der letzte vom Server bestätigte Stand verfügbar.
Noch nicht synchronisierte Offline-Befehle bleiben bis zur nächsten erfolgreichen
Synchronisierung lokal. Revisionskonflikte werden wie bisher über das lokale
Journal behandelt; alte Geräte können bestätigte Stände nicht einfach überschreiben.

## Rein technischer Creator-Prüfablauf

`preview_draft` unterstützt zusätzlich optional `strategy_probe`, beispielsweise:

```json
{"event_index": 0, "steps":[
  {"kind":"move","troop":"guard0","x":3,"y":1},
  {"kind":"advance","ticks":60}
]}
```

Der vorhandene Link bleibt besitzgebunden und 60 Minuten gültig. Ohne Mission
prüft er die Direktpartie, mit Mission ein konkretes Strategieereignis (Index ab
0 oder erstes Strategieereignis). Ausgelagerte Varianten verwenden die erste
Lernstufe und eine feste Auswahl statt Spielerhistorie. Eine eigenständige
Kampagnenfortsetzung oder dynamische, von vorigen Ereignissen abhängige Felder
werden damit nicht simuliert: ungültige Konfigurationen werden ausdrücklich
gemeldet. Der Plan erlaubt bis zu 32 Schritte und 600 Simulationsticks, als
Testbefehle Bewegung, Bauen, Rekrutieren, Forschen und Zeitfortschritt; im
Rundenmodus nur ganze Runden.

Im Browser läuft exakt derselbe TypeScript-Simulationskern, inklusive legaler
Befehle, Phasen und Replay-Wiederherstellung. Es wird kein Profil geladen oder
geschrieben. Ein kompakter technischer Bericht (Phase, Tick, Befehle,
Verweigerungen, Anzahl Einheiten/Gebäude, Replay-Gleichheit, Größe) wird beim
Öffnen des Links erzeugt und über `get_preview_report` abrufbar. Er ist
ausdrücklich ein lokaler technischer Bericht, kein serververifizierter Beweis
und keine manuelle Spielabnahme.
