# Bergfahrt – eine wiederverwendbare Engine

Inspiration: [Hill Climb Racing (Fingersoft)](https://fingersoft.com/games/hill-climb-racing/):
einfache Beschleunigung, Höhenprofil, tatsächliche Traktion und Neigung,
Fahrzeug-Verbesserungen zwischen Fahrten. Keine übernommenen Spielfiguren,
Grafiken, Strecken, Sounds oder Markenzeichen. Die Questoria-Visuals sind
eigenständige Canvas-Illustrationen bzw. Creator-Assets.

**Abenteuer:** Ein definiertes Ziel, anfänglich passende Ausstattung.
Verbesserungen nur, wenn der Creator dies ausdrücklich einschaltet; Garage und
Rohstoffe dürfen nicht die Geschichte blockieren. Im Labor eine gut 28 Sekunden
lange Fahrt, mit eingelegten Münzen und zwei kurzen Luftphasen. Der Traktor
hat getrennte Räder und ein eigenes Chassis.

**Endlos:** Derselbe 60-Hz-Regelkern, gespiegelt fortgesetztes Gelände mit
stetigem Übergang, progressiver Amplitude und begrenzter Rundendauer.
Die Runde endet durch Umkippen oder Safety-Zeitlimit; Bestweite statt
Zielabschlusspflicht. Die Welt kann mehrere Strecken mit derselben Garage
verwenden. Verbesserungen: Antrieb (Beschleunigung/Tempo), Grip, Boost
(Dauer/Leistung). Für Pferde etwa Kondition, Hufe, Galopp; Gas-/Boost-Label und
Fahrzeugtyp sind konfigurierbar. Eigene generiert/gezeichnete Mount-Alternative
mit vier tatsächlich bewegten Gliedmaßen, nicht wechselnder Größe.

**Steuerung:** Große Touch-Beschleunigung und kleiner Brems-/Boost-Knopf,
Multi-Pointer-Capture pro Finger, Pointer-Verlust/Abbruch/Pause löst alle
Bedienelemente. Alternative automatische Beschleunigung vor Fahrt; Tastatur-
und Standard-Gamepad-Wege ohne unnötige virtuelle Pedale. HUD zeigt Distanz
und Münzen, Garage ist nur zwischen Fahrten eingeblendet. Gelände,
Münzen, Räder/Beine und parallaxer Hintergrund werden jedes Bild neu gerendert.

**Sicherung:** Nur Input-Aktionen werden aufgezeichnet. RLE-Batches mit je
maximal 600 Ticks, höchstens 54.000 Ticks und 100.000 Zeichen. Replay berechnet
Verdienst, Upgrade-Kosten, Position, Luft-/Bodenstatus und Ergebnis
deterministisch aus der Ausgangsgarage. Keine vom Client gesetzte
End-Währung. Münzen sind innerhalb der Reise eindeutig; nach einem Fehlversuch
bleiben bereits verdiente Münzen für Verbesserungen verfügbar, ohne dieselben
Münzen nochmals gutzuschreiben. Ein Einzelspiel kann den laufenden Input-Log
checkpointen und die terminale Sitzung explizit abschließen, ohne vorweg
den endgültigen Garagenzustand zu buchen.

Technische Probe: `node tools/m3/hill-climb-probe.mjs`; überprüft
u.a. Replaygleichheit, Typ-/ID-/Ressourcengrenzen, echte Luftzeit,
Upgradeeffekt, Münzen, Retry ohne doppelte Münzen, Endlosnaht und Sicherheitsende.
Keine visuelle Gerätefreigabe oder Prod-Veröffentlichung.
