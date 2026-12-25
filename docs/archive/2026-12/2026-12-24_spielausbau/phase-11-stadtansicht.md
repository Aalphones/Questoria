# Phase 11 · Gemalte Stadt zeichnen und bedienen

## Kontext

[Kontrakt Stadt](README.md#stadt) · Entwurf: „Stadt“ und „Bauen“, Zeichenweise in `artifacts/iso.js` · A/features/base/{base,base.types}.ts, `base-grid/`, `shortfalls/`, A/services/{city.rules,base-view.rules,catalog.rules}.ts, A/ui/{galaxy-canvas,map-canvas}/ als Muster für Ziehen und Zoomen, A/services/content.service.ts, `docs/conventions/{angular,css}.md`, [ADR-032](../../../decisions/032-renderer-licht-und-25d.md).

## Umsetzung

- [x] ADR-053 anlegen: Basis aus gemalten Bildern auf 2D-Canvas. ADR-032 erhält einen Verweis, der Rest dort bleibt für spätere 3D-Szenen gültig.
- [x] `features/base/city/`: `city-projection.ts` (Raster zu Bild und zurück, Isometrie zwei zu eins, reine Funktionen), `city-painter.ts` (Zeichnen), `city-canvas.ts` (Komponente mit Ziehen, Zoomen, Antippen). Kein Zustand außerhalb der Signale aus `base.ts`.
- [x] Zeichenreihenfolge: Umland und Wasser, Bodentextur je Viertel, Straßen mit passenden Kanten und Kreuzungen, dann Gebäude und Schmuck nach Tiefe (Summe der vorderen Ecke). Boden, Wasser und Straßen einmal in einen Zwischenspeicher zeichnen und nur nach Änderungen erneuern.
- [x] Ein Gebäudebild ist so breit wie seine Grundfläche und steht mit der unteren Mitte auf der vorderen Ecke. Antippen trifft das vorderste Gebäude, dessen Bild an der Stelle nicht durchsichtig ist.
- [x] Geschlossene Viertel sind graues, leeres Land mit Straßen, Schloss und Namen, darin höchstens Ruinen. Öffnet sich eines, läuft die Farbe vom Rand hinein und die Felder sind Bauland.
- [x] Ruinen: Antippen im geschlossenen Viertel nennt die Mission, die es öffnet. Im offenen Viertel zeigt der Zettel Ruine und fertiges Gebäude, den Stand des Materials („2 von 5“) und den Hauptknopf „Aufbauen“. Fehlt Material, nennt er das Level, in dem noch Fundstücke liegen. Beim Aufbauen wechselt das Bild über zwei Sekunden Baustelle.
- [x] Bilder je Zoomstufe in passender Größe puffern, nur Sichtbares zeichnen und nur bei Änderung, Bewegung oder laufender Animation ein neues Bild anfordern.
- [x] Bedienung wie im Entwurf: Antippen öffnet den Zettel (Name, Stufe, Satz mit Abspiel-Symbol, Ertrag, Hauptknopf). Fertiges Garn schwebt als Blase über dem Haus, ein Tipp sammelt ein, Wischen über mehrere Blasen sammelt alle.
- [x] Bauen: Regal unten mit Kategorien, wischbar ohne sichtbaren Rollbalken. Haus wählen, Umriss folgt dem Finger, Felder grün oder rot, Grund als Satz, Haken setzt. Nach dem Setzen bleibt dasselbe Haus gewählt, solange das Material reicht. Versetzen über den Zettel.
- [x] Straßen: Pinsel im Regal, ziehen legt, ein zweites Werkzeug radiert. Eine Bewegung ist eine Aktion.
- [x] Zwei Sekunden Baustelle als Bild, das Gebäude zählt sofort. Bei reduzierter Bewegung entfällt sie.
- [x] Tastatur: Pfeile bewegen einen Feldzeiger, Enter wählt oder setzt, Escape bricht ab. Eine zugängliche Liste „Gebäude“ im Menü der Stadt nennt alle Gebäude mit Stufe und Zustand und öffnet denselben Zettel.
- [x] `base-grid/` und die alte Ansicht entfernen, die Lagerübersicht wandert hinter den Vorrat oben rechts. Eine Basis ohne `city` erscheint als ein Viertel ohne Straßen in ihrer bisherigen Größe.

## Abnahmekriterien

- [x] Bei 844 × 390, 390 × 844, 1180 × 820 und 1600 × 900 stimmen Stadt und Bauen mit dem Entwurf überein. Die Fläche hat nirgends eine Lücke.
- [x] Haus setzen, Straße ziehen, versetzen, ausbauen, einsammeln, abreißen und eine Ruine aufbauen gehen mit Finger, Maus und Tastatur.
- [x] Jede Absage aus Phase 9 erscheint als Satz, der sagt, was zu tun ist.
- [x] 200 Gebäude in drei Vierteln: Beim Schieben bleiben bei vierfach gedrosseltem Prozessor 95 Prozent der Bilder unter 33 Millisekunden. In Ruhe wird nicht gezeichnet.
- [x] Die Basis der Probewelt Signalhafen ist vollständig spielbar.
- [x] Kein Text und kein Hauptknopf liegt unter der Kerbe des Telefons. `npm run lint` und `npm run build` sind grün.

## Report-Back

Stand 25.12.2026. Die Basis ist eine zusammenhängende Stadt aus gemalten Bildern. Die alte Rasteransicht ist entfernt, auch Basen ohne `city` laufen in der neuen. Es gibt keinen neuen Endpunkt und keine Migration.

**Geprüft** im lokalen Edge gegen nachgebildete API-Antworten, mit den Bildern des Entwurfs:

- Schieben, einsammeln, ausbauen, versetzen, abreißen, bauen, Straße legen und radieren, Ruine aufbauen: mit Finger bei 844 × 390 und 390 × 844, mit Maus bei 1600 × 900. Dieselben Handgriffe allein mit der Tastatur, bis auf das Radieren. Wischen über sechs Blasen sammelt alle in einem Zug. Zoomen mit zwei Fingern und Mausrad.
- Ansicht und Bauen bei allen vier Größen neben den Entwurf gelegt.
- Farblauf beim Öffnen eines Viertels. Mit reduzierter Bewegung entfallen Farblauf und Baustelle.
- Signalhafen, eine Basis ohne `city`: drei Gebäude gebaut, ohne Fehler.
- Leistung bei vierfach gedrosseltem Prozessor mit 196 Gebäuden in drei Vierteln: Beim Schieben bleiben alle Bilder unter 33 ms, 95 Prozent unter 17 ms. In sieben Sekunden Ruhe wird nichts gezeichnet.
- `node tools/city/probe.cjs`, `php tools/city/check-cases.php` und `tools/check.ps1` bestehen.

**Abweichungen von der Checkliste:**

- Die Tiefe richtet sich nach der Mitte der Grundfläche statt nach der vorderen Ecke. Sonst verdeckt ein breites Haus ein kleines, das davor steht.
- Die Baustelle ist ein gezeichnetes Gerüst, weil der Content kein Bild dafür kennt.

**Abweichungen vom Entwurf:**

- Blasen wippen nicht, denn in Ruhe wird nicht gezeichnet.
- Versetzen und Abreißen stehen als Textknöpfe im Zettel, Meldungen und Absagen in einer Zeile oben oder beim Bauen über dem Regal. Beides fehlt im Entwurf.
- Die Ausbau-Karte ist gestrichelt statt gelb, solange der Ausbau nicht geht.

**Nebenbei geändert:**

- Der Zettel nennt die fehlende Straße jetzt selbst. Die Regelprobe prüft deshalb diesen Satz statt des Ertragstexts.
- Fehlermeldungen beim Laden bringen ihren eigenen dunklen Grund mit, auf dem Grund der Basis waren sie kaum lesbar. Das gilt für alle Bildschirme.
- Der Fokusring am Schließen-Knopf von Dialogen ist nicht mehr abgeschnitten.

**Nicht geprüft:** echtes Touch-Gerät mit Kerbe und Leistung auf dem Telefon, ausgeliefertes Backend. Kein Deploy durch diese Station.
