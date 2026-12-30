# Strategie: Bevölkerung, Bedarf und Marktverträge

Optionaler Baustein `civic` im bestehenden Strategy-Core. Keine zweite Ökonomie,
kein Eingriff in die dauerhafte Stadt. Bestehende Definitionen/Spielstände ohne
`civic` bleiben unverändert. Logistik muss konfiguriert sein.

## Tatsächliche Versorgung

Fertige eigene Wohngebäude haben pro Typ eine Einwohnerkapazität, Startgebäude
können anfangs Bewohner haben. Neubauten beginnen bei null. Alle 20–1200 feste
50-ms-Takte wird der Bedarf je Einwohner aus dem **lokalen** Lager gemeinsam
abgebucht, bei leerem Haus für einen potentiellen Bewohner. Keine Bestellung,
Transport oder globale Bilanz gilt als Versorgung. Bei vollständiger Zahlung
steigt Zufriedenheit von 50 um 25 bis 100; ab 75 zieht ein Bewohner ein, maximal
bis zur Kapazität. Bei fehlenden Zutaten sinkt sie um 25; bis/unter 25 wandert
pro Zyklus eine Person ab. Der tatsächliche Bestand, die Zufriedenheit und der
nächste Versorgungstakt erscheinen direkt am Haus bzw. in der Auswahl.
Gebäudezerstörung entfernt den Haushalt. Ziel `population` mit `amount` zählt
wirkliche Bewohner aller eigenen fertigen Häuser. Das bestehende Schutzgebäude
und Zeitlimit bleiben gültig.

## Tatsächlicher Handel

Bis zu zwölf definierte Marktangebote, je ein Gebäudetyp, Ware, Import/Export,
fester Preis, Losgröße und endliche Loszahl. Ein Los per Button am fertigen
eigenen Markt: Export bucht bereits im Markt gelagerte Waren aus und erhöht
das bestehende globale Geld; Import bucht Geld ab und legt Ware ins Marktlager,
nur wenn einschließlich schon reservierter Lieferungen und Produktionen
Platz bleibt. Volles Portemonnaie, fehlende Ware oder Geld, zerstörte Gebäude
und erfüllte Kontingente blockieren die Transaktion. Kein Gratisgut, kein
Geld durch bloßen Auftrag. Der Markt ist die Handelsgrenze, kein simulierter
anderer Spieler; der anschließende interne Transport funktioniert über die
vorhandenen physischen Träger/Routen. Kein falscher Handelswagen/Vector-Sprite.
Kontingente gelten für die gesamte Partie und lassen sich durch Neubau des
Markts nicht erneuern. Ein bestehendes stockpile-Geldziel kann auch durch
Export finanziert werden. Replay speichert `trade`-Befehle, Haushalte und
verwendete Lose; PHP prüft Struktur, Frontend rekonstruiert deterministisch.

## Kurzes Labor

`tools/strategy/civic-fixture.json`, Beispiel `civic_lab`: Bäckerei produziert
und liefert Brot real zum Markt bzw. Wohnhaus; Markt → Wohnhaus liefert
Wasser. Spieler wartet auf Brot im Markt, verkauft zwei Brote für vier Münzen,
kauft vier Wasser für vier Münzen. Versorgung mit Brot und Wasser lässt die
Bevölkerung von eins auf drei wachsen. 50s Limit, tatsächliches Regelziel nach
400 Ticks = 20s plus menschliche Bedienung. Bestehende Rasterquellen aus
Nachtatelier: 5d31b88f0dc1ea31e942343e7a3e647f.webp (Bäckerei),
f3eb1f2d6ab3680fd6685678d22456e8.webp (Markt),
12fb9c06d177dd6e6f36aa643ae89e8f.webp (Gartenhaus als Wohnhaus),
085a22a19f62c7c98e5d4c59ea885350.webp (Tock als Träger). Im Weltkontext nach
Freigabe wiederverwenden, ggf. IDs ersetzen. Keine Veröffentlichung.

Grenzen: kein freier Marktpreis, keine Verhandlung oder eigenständige
Außenhandelsroute, Handel mit KI/Mitspieler, Steuern, Arbeitskräftezuweisung,
soziale Klassen oder Stadtmigration über Partiegrenzen. Versorgung vollständig
oder nicht; keine getrennte Gewichtung/Nachfragekurve je Bedürfnis. Keine
serverautoritative Wettbewerbsergebnisse. Kein manueller Spieltest.
