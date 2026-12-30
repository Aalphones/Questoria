# Spielgefühl: Karten, Logik, Rechen- und Messwerkstatt

Stand 30.12.2026. Abgleich mit den ursprünglichen Projektskizzen in
[Interaktive Mechaniken](2026-12-30_interaktive-mechaniken.md), dem früheren Plan
[Aufgabe in der Szene](../archive/2026-12/2026-12-24_spielausbau/phase-4-aufgaben.md)
und den konkreten Lernaufgaben. EDURINO und ANTON sind vom Betreiber benannte
Referenzen, keine verpflichtende Zielgruppe für Questoria.

Die Referenzen erklären Eingabe und Spielrhythmus, nicht das einzubauende Werk.
Ausschließlich eigene Oberfläche, bestehende Questoria-Assets und ihr eigenes
Sound-System; keine fremden Grafiken, Level oder Musik übernommen. Die
Mechaniken bleiben frei konfigurierbar für erzählerische und nichtpädagogische
Welten. Keine Zeitstrafe als Voraussetzung für Erfolg, keine Geschicklichkeits-
prüfung bei der Bedienung. Die folgenden Änderungen sind tatsächlich im
Frontend und lokalen Regelfunktionen implementiert.

| Event | Referenz und konkreter Befund | Questoria-Überarbeitung | Kurze Laborprobe (20–60 s; empfohlener Content) |
|---|---|---|---|
| `multiple_choice` | [ANTON](https://anton.app/de/): unterschiedliche interaktive Frage-/Antwortformate; [EDURINO](https://www.edurino.com/collections/lernspiele): kleine, sichtbare Spielhandlungen. | Bestehende Zufallsreihenfolge und Antwortbilder bleiben. Auswahl reagiert taktil, Treffer haben kurze eindeutige Bewegung und akustische Rückmeldung, falsche Auswahl kann korrigiert und Mehrfachauswahl insgesamt geleert werden. Keine zusätzliche Dialogseite. | Eine Suche nach einem von vier Spielsteinen, zweite kurze Mehrfachauswahl. |
| `text_input` | [Osmo Words](https://www.playosmo.com/products/genius-words): einzelne Zeichen lösen einen Bild-/Wortauftrag und verändern die Spielansicht. | Eingabe als reaktives Terminal mit Statuslicht und Erfolg-/Korrekturanimation; Zahlentastatur auch auf Tablet/Desktop, Löschen/Rücktaste, physische Tastatur bleibt nutzbar. Wort-/Zahlengültigkeit unverändert, keine Lösung aus Teilzeichen ableiten. | Ein kurzes Wort und ein Zahlenschloss, nicht zehn Rechnungen. |
| `word_match` | [Osmo Genius Starter Kit](https://www.playosmo.com/products/genius-starter-kit): greifbare Wort- und Zahlentäfelchen. | Maus, Stift und Touch ziehen eine Wortkarte tatsächlich zum Bild; Ziel wird beim Darüberfahren sichtbar, richtige Karte haftet als Wortetikett am Bild, Paarfortschritt und akustisches Feedback. Beide Reihen können weiterhin per Tipp/Tastatur ausgewählt werden. Beim Fehlgriff geht die Karte zurück. | Drei Bild-/Wortpaare auf einer Werkbank. |
| `memory` | [Ravensburger, Spielregel](https://www.ravensburger.org/spielanleitungen/ecm/Spielanleitungen/26633%20anl%201429398.pdf?ossl=pds_text_Spielanleitung#page=12): genau zwei Karten pro Vergleich, richtige Paare werden gesammelt. | Tatsächlicher Zwei-Karten-Vergleich (dritte Karte bei Nichtpaar nun gesperrt), bestehender 3D-Flip, sichtbare Sternsammlung bei Paaren mit kurzem Bewegungsfeedback, aktives Fokusraster und Vorleseoption bleiben. | Ein 3-Paar-Feld, Bildvarianten bei längeren echten Levels. |
| `light_sequence` | [Hasbro, Simon-Spielregel](https://instructions.hasbro.com/en-gb/instruction/simon-game-for-kids-ages-8-and-up): steigende Licht-/Tonfolgen, klarer Vorführungs- und Eingabezyklus. | Sichtbare Phasen (Hören, selbst spielen), Fortschrittsperlen und reagierende Pads; ohne alle kommenden Signale zu verraten. Treffer einer wachsenden Folge hörbar, freie Aufnahme hat Zähler/Wiedergabestatus, erneutes eigenes Spielen unterbricht die Wiedergabe. Bestehende Rhythmen und Instrumentbilder bleiben gültig. | Vier Signale, erste Folge Länge drei, keine lange Pflichtsequenz. |
| `sorting` | [EDURINO Robin](https://www.edurino.com/blogs/edurino/rechnen-lernen-mit-robin-welche-figur-ist-ab-wann-geeignet): Sortieren, Ordnen und Mengen vergleichen. | Bestehende Pointer-basierte Aufnahme bleibt; klar markiertes Ablageziel, Gegenstand landet sichtbar animiert im Korb, sammelbares Fortschrittsband, akustische Rückmeldung. | Vier Gegenstände, zwei Körbe, direktes Ziehen. |
| `number_line` | [Math Learning Center, Number Line – Bedienung](https://apps.mathlearningcenter.org/number-line/info/info-how-to.html): bewegliche Markierungen und Sprünge, beschriftete oder unbeschriftete Ticks. | Ein Spielstein wandert über eine durchgehende Skala, rastender Schieberegler statt millimetergenauer Berührungen; Landen prüft den Wert, alle Felder bleiben direkt antippbar, per Tastatur wählbar. Kein Anzeigen versteckter Zahlen. | Kurze Skala 0–10, Spielstein an eine gesuchte Zahl ziehen. |
| `logic_path` | [Osmo Coding](https://www.playosmo.com/products/coding-starter-kit): Codebausteine zusammenstellen und Figur durch eine Welt führen; [SmartGames IQ Puzzler](https://www.smartgames.eu/uk/one-player-games/iq-puzzler-pro-0): greifbare Kacheln und sichtbarer Lösungseffekt. | Roboter ist ein persistentes, zwischen Feldern interpoliertes Objekt statt unabhängig ein- und ausgeblendeter Symbole, mit Richtungsdrehen, Blockier-Reaktion und Schrittstand. Leitungen rotieren kontinuierlich visuell (Ports bleiben regelkorrekt), Energie fließt live vom Ursprung über tatsächlich verbundene Felder; Zielzählung und Prüfung bleiben regelbasiert. | Roboter um eine Wand mit vier Befehlen, 3-Kacheln-Verbindung in eigener Station. |
| `attention` | [EDURINO Ollie](https://www.edurino.com/products/figur-ollie-aufmerksamkeit-konzentration): Reize selektieren und Ablenkung ignorieren. | Stabile Arena: spät erscheinende Ziele belegen schon reservierte Plätze, bewegte Ziele haben unterschiedliche Bewegungspfade/Phasen, sichtbare Treffer und Fehlgriffreaktion, Hintergrund und Sammelfortschritt. Pause, langsames Tempo, alles zeigen, Tastatur und freiwillige Messung bleiben. Keine Zeitwertung. | Zwei Sternsignale zwischen drei Ablenkungen; gestaffeltes Erscheinen; Stopp/Los mit kurzer Wartephase. |
| `quantity_board` | [Math Learning Center, Number Frames](https://www.mathlearningcenter.org/apps/number-frames): Gegenstände strukturieren und Mengen konkret bewegen; [EDURINO Robin](https://www.edurino.com/products/figur-robin-erstes-rechnen-bis-10): Zerlegen und Zusammensetzen. | Echte Pointer-Aufnahme eines Stücks (Maus/Touch/Stift), bewegtes Stück und hervorgehobene Zielschale. Gewichtserhaltender Umtausch mehrerer Einheiten in ein Bündel, Vorrats-/Kapazitätsgrenzen, verständlicher Zähler, Zweitipp und Rückgängig. | Zwölf Einzelstücke auf einer Schale, zehn per Transfer zu einem Bündel, Endbild zwei Einzelstücke und ein Zehner. |
| `cell_grid` | [Math Learning Center, Number Frames – Bedienung](https://apps.mathlearningcenter.org/number-frames/info/info-how-to.html): farbige Zähler auf gerasterten Rahmen; Gruppierung. | Auswahl eines Spielsteins/Radierers und echte Pinsel-Geste über die Tafel; auch bei schneller Bewegung werden Zwischenfelder gerastert, gesperrte Zellen bleiben unverändert. Ganze Geste mit einem Undo rückgängig, animierte Zählgrafik, Einzelfeld-Klick/Tastatur und Zoom bleiben. Bei nichtrechteckiger Mauer wird das tatsächlich getroffene Feld bemalt. | Kleines 3×3-Muster ergänzen oder einen Balken darstellen. |
| `measuring_tool` | [Math Learning Center – Math Clock](https://apps.mathlearningcenter.org/math-clock/info/info-about.html): bewegliche gekoppelte Uhrzeiger; [EDURINO Alex](https://www.edurino.com/collections/die-uhr-lernen/products/figur-alex-die-uhr-lernen): Uhrzeiten durch Einstellen erkunden; [MLC Math Apps](https://www.mathlearningcenter.org/apps): Mess- und Geldwerkzeuge. | Zeiger sind direkt greifbar, Minutenbewegung über 59→0 trägt in die Stunde weiter und rundet erst bei Anzeige; 60 Ticks, Uhrzeigerwahl als Tastaturalternative. Gefäß, Thermometer, Lineal und Zeitachse lassen sich direkt bewegen, Flüssigkeit und Markierung folgen sichtbar. Münz-/Gewichtstücke werden aus dem Vorrat auf Kasse/Waage gezogen oder getippt. Waage bewegt sich abhängig von Differenz, Kalender hat Wochentagsraster. Alternative gültige Stückkombinationen möglich; eine komplette Geste kann rückgängig gemacht werden. | Ein Instrument je kurzem Level: 3:30, 7/10 l, 18 °C, 2005, 3 € per Münzen bzw. 600 g per Gewichte, ein Kalendertag. |

Die Montagegruppe bearbeitet `arrangement` gemeinsam mit
`assembly_composer` und `puzzle`; diese Änderung umfasst keine zweite
inkompatible Montage-Engine.

## Rückwärtskompatibilität und Prüfung

- Bestehende Event-IDs, Content-Schemata, Scoring, First-Try-/Retry-Ergebnis und
  persistierte Interaktionsschlüssel bleiben unverändert.
- Zieh- und Pinselzustände sind flüchtig (kein persistierter Pointer). Die
  tatsächliche Ablage oder geänderte Raster-/Instrumentwerte gehen wie bisher
  in den Spielstand; eine Zeiger- oder Pinselbewegung belegt nur einen Undo-Eintrag.
- Animation besitzt eine reduzierte Darstellung bei `prefers-reduced-motion`.
  Die Interaktionshandlung ist weiterhin sichtbar und funktioniert ohne Animation.
- Technische Prüfungen: Angular-Templatekompilierung, ESLint, Produktionsbuild
  und 12 lokale Regelproben zu Korrektheit von Mengen-Umtausch und Kapazität,
  Malstrich, Raster-Sperren, Uhr-Rollover, Stückkombinationen, Roboterpfad,
  Netzwerkverbindungen, Reizspawns, Zahlenstrahl, Texteingabe und Kartenpaaren.
  Build erfolgreich; bestehende Warnschwelle für mehrere Komponenten-
  Stylesheets wird weiterhin überschritten, kein Budget-Fehler.
- Kein manueller Spieltest und kein Deployment; beides bleibt beim Betreiber.
  Unterbrechungen/automatische Speicherpfade werden nicht durch neue
  persistierte Datenformate gefährdet; reale Touch-/Darstellungsabnahme auf
  verschiedenen Geräten bleibt offen. Keine vollständige Gleichwertigkeit
  mit kommerziellen Vorbildern behauptet.
- Das Labor sollte vorhandene eigene Werkbank-, Garten- und Sternlaborbilder
  statt seiner ursprünglichen neutralen Hintergrundfläche einsetzen. Speziell
  Kasse/Waage benötigen im Content Stückelung und bei der Waage den Referenzwert
  600 g, damit die im Renderer ergänzten direkten Werkzeuge sichtbar werden.
  Das Labor bleibt eine kurze Vorführung, komplexere Varianten sind den Welten
  vorbehalten.
