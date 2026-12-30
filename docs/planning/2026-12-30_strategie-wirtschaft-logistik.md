# Strategie-Ausbaustufe: Wirtschaft und echte Lieferwege

Diese Ausbaustufe der bestehenden isolierten Strategiepartie entspricht dem
Wirtschafts-/Logistikabschnitt des Konzepts 14030d52f746e0414e4e886ffd5890f9
v8. Keine zweite Spieler-Stadt, keine Änderungen an den Stadtregeln,
keine Übertragung frei produzierter Waren ins dauerhafte Inventar.

## Daten und Regeln

- Das optionale `logistics`-Modul ermöglicht lokale, pro Gebäudetyp pro Ware
  definierte Lagerkapazitäten; ein autorisierter Startbestand steht je
  Startinstanz in `stock`. Neubauten beginnen leer. Das bisherige globale
  Ressourcenmodell für Bau, Training, Forschung und bestehende direkte
  Produktion bleibt getrennt und unverändert. Einfachere Szenarien brauchen
  das Modul nicht.
- Ein optionales datengesteuertes Rezept hat mehrere Eingangs- und
  Ausgangswaren, ganzzahlige Mengen, eine Laufzeit in festen 50-ms-Takten.
  Eine fertige eigene Produktionsstätte prüft alle Zutaten und reserviert
  Platz für alle Erzeugnisse einschließlich unterwegs reservierter Fracht.
  Zutaten werden atomar genau einmal mit dem gemeinsamen Ledger
  verbraucht; Erzeugnisse gelangen erst beim Fertigstellen ins Lager.
  Fehlende Zutaten, volle Ausgänge und laufende Produktion sind sichtbar.
- Eigene wiederkehrende Routen mit Quelle, Ziel, Ware und Paketmenge
  können als Anfangsrouten authoriert oder vom Spieler auf der Karte
  hinzugefügt bzw. abgebrochen werden. Ein freier Träger wird an der
  Quelle mit echter vorhandener Fracht beladen (Abbuchung und Reservierung
  am Ziel im selben Simulationsschritt); er läuft in festen Schritten
  über das echte Kartenraster. Die Menge gehört bis zur Auslieferung dem
  Träger, nicht gleichzeitig einem Lager. Maximal zwölf Routen und zwölf
  physisch dargestellte Frachtträger, pro Route höchstens einer gleichzeitig.
- Wege verwenden eine gemeinsame deterministische, begrenzte
  Multi-Source-Rastersuche; gesperrtes Gelände und Gebäudegrundflächen
  werden beachtet. Ein unterwegs neu blockierter Weg wird neu berechnet
  oder der Träger wartet mit seiner Fracht. Der freie Platz am Ziellager
  wird nicht doppelt vergeben. Ein volles Ziellager startet keine neue
  Fracht. Abbruch bzw. Zielzerstörung gibt die Zielreservierung frei;
  beladene Träger bringen die Fracht zurück zur weiterhin existierenden
  Quelle. Bei vollem Quelllager oder gesperrtem Rückweg behalten sie
  die Fracht, bis Rückgabe möglich ist. Zerstörte Quelle: bereits
  geladene Fracht darf noch zum intakten Ziel gelangen; sind Quelle
  und Ziel verloren, wird die Fracht ausdrücklich verloren. Ein am
  Ziel abgelegtes Paket kann nie erneut gutgeschrieben werden.
- `goal.kind=delivery` gewinnt erst nach tatsächlich eingetroffener
  kumulativer Menge in einem bestimmten eigenen Startlager. Dessen
  Verlust beendet die Partie. Rohstofferzeugung, Lagerstand, Route und
  unterwegs befindliche Fracht zählen nicht als Lieferung.
- Speicherung bleibt im vorhandenen Strategie-Replay: optionale lokale
  Bestände, Zeitreste, Route, Position, Ladung, Reservierung (aus
  laufenden Frachten abgeleitet), kumulative Lieferung und Befehle.
  Alte Definitionen/Checkpoints enthalten weiterhin keine neuen Felder.
  Die begrenzte Logistik-Checkpoint-Größe ist 64 KB; alte Partien
  behalten ihre 24-KB-Grenze. Maximal 40 Entitäten, 128 Befehle und
  ursprünglich begrenzte Szenariodauer unverändert. PHP prüft Form/
  Umfang, die bestehende tatsächliche deterministische Wiederholung im
  Frontend prüft den vollständigen Spielstand.

## Darstellung

Kompaktes HUD zeigt den wirklichen Fortschritt am Lieferziel. Lokalbestände
mit Balken, Kapazität, eintreffender Reservierung und Produktion werden
durch Antippen des Gebäudes einsehbar. Eine Ware antippen, Menge wählen und
passendes Ziellager antippen; die Route verwendet dieselben navigierbaren
Buttons auch bei Tastatur/Controller. Routen über ⇄ einsehen/abbrechen.
Blockierte Wege, fehlende Ware und volles Ziellager haben kurze
visuelle Statuszeichen mit zugänglicher Beschreibung. Träger-Position
wird interpoliert; tatsächliche Rasterposition und Fracht kommen aus der
Simulation. Keine neue erfundene Vektorgrafik für Spielobjekte: echter,
weltbezogener `carrier_sprite_asset_id`; ohne Bild wird nur ein bewegter
UI-Ladungsindikator gezeigt. Bestehende neutrale UI-Icons bleiben.

## Kurze Labor-Konfiguration (nicht veröffentlicht)

Datei `tools/strategy/logistics-fixture.json`, zusätzlich Beispiel
`logistics_lab` in get_schema(strategy_simulation, 2). Zwei Anfangsrouten
Korn → Mühle und Mehl → Bäckerei. Die Mühle nimmt zwei Korn und erzeugt
Mehl; Bäckerei nimmt Mehl **und** Wasser und erzeugt Brot **und** Kleie.
Die Spieleraktion besteht darin, Brot an der Bäckerei zu wählen und
Markt-Lager anzutippen, eine wiederkehrende Brotlieferroute. Ziel:
sechs tatsächlich eingetroffene Brote. Maximal 50 Sekunden konfigurierte
Partiedauer; regeltechnischer Probeablauf wenige Sekunden plus tatsächliche
Bedienzeit. Keine Wissensfrage.

Verifizierte vorhandene Rasterquellen aus Nachtatelier
(Welt 6a4e620d7d1de4057182d730e56e1a69, Release
dcbe1bbe943e9ca9eb9aa7d01e8cf9e4):
- Gartenhaus (Korngarten): 12fb9c06d177dd6e6f36aa643ae89e8f.webp
- Mühle: 4c02e2d39bb377b3745f40500f0bea0d.webp
- Bäckerei: 5d31b88f0dc1ea31e942343e7a3e647f.webp
- Markt: f3eb1f2d6ab3680fd6685678d22456e8.webp
- Tock neutral (Träger): 085a22a19f62c7c98e5d4c59ea885350.webp

Die Laborwelt enthält noch keine passenden Rastermedien. Vor tatsächlichem
Einspielen im betreffenden Weltkontext freigegebene Medien wiederverwenden/
kopieren und bei abweichenden IDs die Konfiguration ersetzen. Kein
Fremdmaterial, keine neue Worker-Produktion. Die Beispielkonfiguration
wurde nicht als eigene Welt angelegt oder veröffentlicht.

## Technische Nachweise und Grenzen

`node tools/strategy/logistics-probe.cjs` prüft echten Erfolg am
Lieferziel, mehrfache Zutaten und Ausgänge, Kosten/Reservierung,
kapazitätsbedingte Engpässe, blockierten Weg vor Abfahrt, tatsächlich
unterbrochenen Transport durch einen neu gebauten Block und automatisches
Weiterlaufen bei dessen realer Zerstörung, Abbruch, Rücktransport nach
tatsächlicher Zielzerstörung, Mengenerhalt, deterministische
Wiederaufnahme und manipulierte Checkpoints. Anschließend
`php tools/strategy/logistics-probe.php`: echtes MCP-Schema, Beispiel,
semantische Prüfung und alte/neue Savegame-Struktur. Legacy-/Forschung-
Proben weiterhin ausführen. Angular-Build, Lint, PHP-Lint.

Nicht umgesetzt: Einwohner-/Personalzuweisung und Bedürfnisse, eigener
Arbeitskräftemangel (derzeit begrenzte Frachtträger), externer Handel,
Diplomatie, Wasser-/Lufttransporte und Straßen-/Torregeln, Auswahl von
Ersatzlagern, automatisches Routing zwischen allen Produktionsstätten,
Warenvernichtung durch Angriffe auf Träger selbst, globale Umverteilung
ins Inventar oder serverautoritative Wettbewerbe. Die vorhandenen
Kampfregeln können Gebäude zerstören; Transport reagiert auf die
tatsächliche dadurch geänderte Karte. Kein separater Welttyp, keine
manuellen Spieltests, keine Veröffentlichung.
