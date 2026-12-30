# Wirtschaftliche Vertiefung (Konzept v8, Abschnitte 2/3/7)

Optionales `economy` erweitert die vorhandenen Civic-/Logistics-Slices. Altes
Profil und alter Checkpoint ohne Modul ändern sich nicht. Realer Bewohnerpool
begrenzt Jobs je Gebäude, keine Doppelzuweisung; nach Hausverlust/Wegzug wird
deterministisch von den späteren Zuweisungen abgebaut. Bau, Rezepte, globale
Produktion, Training, Forschungsstätte, Trägerzahl sowie Dienste werden durch
konfigurierte Arbeitsplatz-Rollen/Minimum eingeschränkt. Offene Bau-, Rezept-
und Trainingsaufträge behalten ihren Rest; ohne Träger warten Frachten. Der
Rundlauf-Scheduler verteilt knappe Träger unabhängig von festen Taktvielfachen.
Arbeitskräfte können direkt am ausgewählten Gebäude über +/- umverteilt werden.

Wohnstufen nutzen den existierenden Haushalt: je Stufe Kapazität, Bedarf je
Einwohner, Abgaben und benötigte Dienste mit Distanzprüfung und Personal.
Aufstieg erst nach mehreren erfolgreichen Zyklen am Kapazitätslimit, Abstieg
erst nach konfigurierter Zahl fehlgeschlagener Zyklen. Abgaben nur für bereits
versorgte Bewohner. Unterhalt belastet den existierenden globalen Vorrat je
Intervall; bei Mangel ruht betroffene Arbeit bis zur nächsten erfolgreichen
Zahlung. Lokale Rezeptbuchung verwendet gemeinsame `prepareRecipe`- und
Kapazitätsprimitive. Optionale kumulative Produktion je Site/Ware zählt
fertiggestellte Ausgaben (global nur tatsächlich erhaltene, nicht Überlauf).

Handelsangebote können an konkrete simulierte Partner mit begrenzter Kasse
und Warenlager gebunden werden. Preis `max - floor((max-min)*Bestand/Kapazität)`
pro Los. Käufer und Verkäufer werden in derselben Transaktion real belastet
und gutgeschrieben, inklusive Partnerkapazität und globaler Geldgrenze. Ein
Partner ohne Ware oder ohne Geld blockiert. Die vorherigen festen Angebote
bleiben kompatibel. Ein Kauf am Markt ist die externe Handelsgrenze.

Rundfahrt: bis acht geordnete Stopps, je tatsächlicher Quellbestand abzüglich
Mindestreserve, Ladegut und Menge, Zeit vor Abfahrt, Zielreservierung und
physische Wegprüfung. Ankunft aktualisiert den Stopp, legt Waren ab und behält
die letzte Position für die nächste Abfahrt. Bei Blockade warten, Abbruch
schickt vorhandene Fracht zur Quelle nach bestehender Regel. Unmögliche
Standortverbindungen bleiben sichtbar blockiert. Warteposition wird mit dem
vorhandenen Trägersprite angezeigt. Keine Vektor-Spielobjekte hinzugefügt.
Keine frei umkonfigurierbaren Stopps während einer Partie; Spieler aktiviert
oder bricht die authorierten Rundfahrten ab. Kein alternatives Ersatzlager
oder externe Karawane in diesem Modul; Inseltraversierung durch gemeinsame
Navigationsmodule. Kein dauerhafter Stadttransfer.

Lab `tools/strategy/economy-fixture.json` (50s Limit): Arbeit in Bäckerei
zuweisen, Brot verkaufen und Wasser kaufen; Markt ist personell besetzter
Dienst und Transportarbeitsplatz. Reale Lieferungen lassen die Wohnstufe
aufsteigen und vier Bewohner ansiedeln. Probe gewinnt nach 20s simulierter
Spielzeit; echte bekannte Nachtatelier-Raster-Sprites wie civic-Lab.
Keine Veröffentlichung, kein eigener Welttyp, keine manuellen Spieltests.
