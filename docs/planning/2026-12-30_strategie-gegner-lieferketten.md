# Solo-Gegner: reale lokale Wirtschaft und Ausweichlager

`opponent.local` ergänzt das vorhandene globale KI-Konto. Dieselben
Gebäude-/Lager-/Rezept-/Wohn-/Arbeitskataloge und dieselben reinen Funktionen
für Produktion, Verbrauch, Arbeit, Transporte und Markt werden aus Sicht
der gegnerischen Seite verwendet; keine zweite Simulations-Engine. Eigene
Startlager (auch feindliche `stock`-Werte), eigene Start-Routen/Pläne und
optional abweichende Trägergrenze. Zustand `opponentLocal` mit lokalen Stocks,
Transporten, Bewohnern, Zufriedenheit, Stufen, Personaleinsatz, Unterhalt und
Loskontingenten. Das externe Lieferantenkonto bleibt eine einzige geteilte
Bilanz in `economy.suppliers`; der zweite Actor verwendet diese live beim
Handel und speichert in seinem Unterzustand **keine Kopie** dieser Bilanz.
Globales Geld bleibt getrennt; lokales Brot/Wasser landen nie heimlich im
Gegner-Konto. Fracht und Bewohner nutzen bestehende echte Regeln und Zeiten.

AI bewertet lokale Zutaten-/Wohnbedürfnisse, Mindestbestand, bereits belegten
Lagerplatz plus eingehende Reservierung, Quellen mit real vorhandenem Gut,
Mitarbeiterbedarf für Produktion/Transport/Bau/Forschung/Dienste. Sie teilt
freie Bewohner zu, zieht bei Bedarf Personal aus niedriger priorisierten
Aufgaben ab, legt wiederkehrende Routen mit realer Paketgröße und Reserve an,
storniert erledigte oder nicht länger sinnvolle eigene dynamische Routen,
aktiviert passende konfigurierte Rundfahrten, kauft nur vom tatsächlich
solventen Partner und verkauft nur Ware, die physisch im eigenen Markt liegt.
Rezeptproduktion, Verbrauch, Abgaben, Unterhalt, Zuwachs/Wegzug erfolgen im
normalen Versorgungstakt. Der AI-Reducer ruft dieselben validierten Befehle
auf; die privaten Befehle haben eigene deterministische IDs und werden nie
als Spielerhistorie gespeichert. Sichtbares Gegner-Lagerpersonal/Fracht
bleibt grafisch unterscheidbar; nur beobachtbare Gegner-Fracht wird gezeichnet.

Routen `reserve` und `fallbacks`: Paket bei Abfahrt nur oberhalb der
Quellreserve abbuchen. Primärlager vor Alternativen prüfen; bei in-flight
Blockade wird genau dieselbe physische Fracht nur dann zum Ersatzlager
umgeleitet, wenn Platz einschließlich anderer Reservierungen und ein realer
freier Weg bestehen. Die alte Reservierung entfällt durch Wechsel der
Fracht-Ziel-ID. Kein erneutes Abbuchen, kein Teleport, keine Gutschrift vor
Ankunft. Falls das Ziel vernichtet und keine Alternative möglich ist:
Rückkehr zur Quelle (oder bestehende Verlustregel). Abbruch bleibt Rückkehr.
Spieler kann bei Quellenwahl Mindestreserve und optional automatisch
passende eigene alternative Ziellager auswählen, authorierte Reihenfolge
bleibt über MCP möglich. Rundfahrten behalten ihre geordneten Stopps;
Ausweichalternativen gelten normalen Lade-/Lieferwegen.

KI verwendet außerdem reale eigene Reparaturen mit Kosten, Tore bei
sichtbarer Gefahr, atomare Mauerabschnitte bei vorhandenem autorisierten Typ
und quota, Formationsaufträge bei sichtbaren Gegnern. Keine künstliche
Reparatur oder fremde Kasse. Weitere Geländeaktionen verwenden gemeinsamen
Actor-Parameter, soweit im integrierten Terrain-Modul implementiert.

`tools/strategy/opponent-local-fixture.json` (`opponent_local_lab`) führt
zwei lokale Siedlungen mit vorhandenen Nachtatelier-Raster-Sprites vor.
Gegner weist selbst Personal zu, legt Brotlieferungen zum eigenen Wohnhaus
und Markt an, verkauft bezahltes Brot, kauft Wasser, liefert es tatsächlich
an eigene Bewohner, erhöht Wohnstufe und wächst von drei auf vier Personen.
Regelprobe 30s Schutzzeit bestanden; Ersatzlager-Test löst tatsächlichen
Wegeblock mitten auf Fracht aus und beweist Mengenerhalt. Terrainprobe zeigt
bezahlt reparierten sowie atomar errichteten gegnerischen Wall. Kein
Multiplayer, keine Veröffentlichung/Spieltests, keine GPU-Aufträge.

Grenzen: ein menschlicher Spieler gegen eine KI-Seite gemäß heutigem
Side-Vertrag. Keine eigenständigen parallelen KI-Fraktionen, Handelsroute
zwischen Weltkarten, freie Preisverhandlung, vollständige militärische
Belagerungsplanung oder echte ausländische Transportkarawane. Beide Seiten
haben gemeinsame authorierte Kataloge, unterschiedliche Fraktionsprofile
und Startbedingungen möglich. Die KI plant aus lokalen Engpässen und
Prioritäten, nicht als universeller optimaler Wirtschaftssolver.
