# Wirtschaftende Solo-Gegner-KI

Anspruch: lokale Partie gegen KI, kein Multiplayer. Optionales `opponent`
Profil besitzt reales separates Startkonto und eigene Reserven, Denkintervall,
Bau-/Einheitenlimits, Bauradius, Risiko, Aggression, gewünschte Typen mit
Anzahl/Priorität, Forschungsliste und Handelspartnerangebote. Der Simulator
verwendet exakt denselben geprüften Befehlspfad für Bau, Ausbildung,
Forschung/Modernisierung und Bewegung. Actor wird nur im internen lokalen
Aufruf gesetzt; der öffentliche Spieler-Befehlspfad und das gespeicherte
Spielerjournal können keinen KI-Akteur wählen. KI-Zustand und Konto werden
im Replay aus Konfiguration, Simulationstakt und Spielerbefehlen exakt
rekonstruiert. Keine externen Daten, keine verborgenen Zielkoordinaten, keine
kostenlosen Ressourcen. Bereits vorhandene einfache Gegner ohne `opponent`
behalten ihre bisherigen Regeln.

Bei jedem Denkintervall bewertet die KI Ressourcenbedarf, vorhandene Gebäude,
verfügbare Forschung, Truppenverluste sowie Platz und erkundeten Baugrund.
Fehlende Produzenten für nachgefragte Rohstoffe haben Vorrang; tatsächlich
bezahlte Bauaufträge und periodische Produktion finanzieren weitere Arbeit.
Reserveschutz gilt für ausgegebene Rohstoffe, nicht für unbeteiligte Engpässe.
Rekrutierung verwendet echte freigeschaltete Einheiten, echte Trainingsstätte,
Kosten und Aufträge. Forschung verwendet eigene Fraktionsregeln, Kasse,
Forschungsstätte und Epoche. Ungültige Kandidaten werden atomar verworfen,
andere Vorschläge versucht; nach Verlust von Gebäuden/Truppen wird neu geplant.
Pro Think-Intervall maximal ein gültiger Befehl, maximal 200 Kandidatenprüfungen; der Bauplatz-Suchbereich rotiert, damit ungültige vordere Plätze weitere Vorschläge nicht dauerhaft blockieren.

Bei optional konfigurierten realen Handelspartnern kauft/verkauft der Gegner
mit dem ausdrücklich separaten globalen Konto an einem tatsächlich eigenen
fertigen Markt. Partnerwaren, Partnerkasse, Preisgrenzen, eigene
Ressourcenobergrenzen und Kontingente gelten gemeinsam mit dem Spielerhandel.
Kein geschenkter Rohstoff oder unechter Handel. Der Gegner nutzt den einfachen
kontobasierten Wirtschaftsmodus, **nicht** ein zweites lokales Lager-/Wohnraum-
System. Keine AI-interne lokale Routenplanung, komplexe Arbeitsverteilung oder
selbstorganisierte Bedürfnisstufen; lokale Spielerseite nutzt existing economy.

Taktik: sichtbare Gegner als erreichbare Zielvorschläge, nicht erkundete
Bereiche als Aufklärungsziele, Rückzug verletzter Einheiten zu eigenen
Gebäuden. Pfadprüfung aus gemeinsamem Bewegungsmodul. Bei blockierten Wegen
neu bewerten. Kein Angriffsauftrag ohne Aggression oder bei nicht feindlicher
Beziehung. Einfacher Nahbereichs-Autokampf bleibt als Verteidigung.
Keine exakte Deckungsbewertung, Gruppenformationplanung, KI-Belagerungsplanung,
folgende freie Taktik oder adaptive Schwierigkeit über mehrere Partien.

`tools/strategy/opponent-fixture.json` (MCP `opponent_lab`) ist eine kurze
Schutzmission mit echten vorhandenen Nachtatelier-Raster-Sprites. Die KI baut
und bezahlt einen Produzenten, verdient Vorräte, bezahlt Forschung, erreicht
eigene Epoche, bildet wiederholt Wachen aus und navigiert. Spieler schützt
eigenes Lager 20 Sekunden. Regel-Probe zeigt zusätzlich echte Zerstörung eines
Produzenten und Wiederaufbau, keine Aktion ohne Geld, abgeschlossene reale
Handelstransaktionen, keine manipulierten KI-Finanzen oder Befehle im Journal,
exaktes Replay. Nicht veröffentlicht, keine manuellen Spieltests.
