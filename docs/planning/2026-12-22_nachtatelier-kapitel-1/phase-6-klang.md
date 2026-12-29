# Phase 6 · Stimmen, Musik und Geräusche

## Kontext

[Stimmvorschläge](figuren.md#stimmen), [Drehbuch](drehbuch.md) · Skills `vertonung` und `audio-erzeugen`, T/voice-tools/`{README.md,voices.json,voice_lines.py}`, T/`ASSET_REQUIREMENTS.md` (Musik und Geräusche), T/`README.md` Abschnitt „Bilder und Sprachzeilen beauftragen“. Beginnt erst, wenn die Texte aus Phase 5 feststehen, sonst wird doppelt aufgenommen.

## Umsetzung

- [ ] Zusätzlich die Sternbedingungen, Sammelziele, Fundorte und Gewinne in beiden Lernstufen hörbar machen. Für den Jubel und die vier Entdeckungen passende Geräusche erstellen und mit den Szenen verknüpfen. Keine Pointe vorab verraten. Beim Überspringen Ton beenden, keine Stimme überlagern und den Nachspann frei lassen.

- [ ] Je Figur zwei Probezeilen aus dem Drehbuch erzeugen und nebeneinander anhören. Keine zwei Hauptfiguren klingen gleich. Sascha bestätigt die Besetzung, danach in `voices.json` eintragen. Romy (Mia) und Zwirn (Felix) sind freigegeben.
- [ ] Aussprache prüfen: Romy, Elian, Jaro, Tilda, Knurps, Belmira. Klingt ein Name falsch, lautschriftlich an das Werkzeug geben, der angezeigte Text bleibt.
- [ ] Alle Dialogzeilen samt `text_simple`, Zurufe im Klettern, Zettel in Atelier und Stadt, Aufgabenfragen und Torfragen erzeugen. Wörter auf Lesekarten bleiben stumm.
- [ ] Jede Aufnahme anhören. Verschluckte Anfänge, falsche Betonung und Fremdlaute neu erzeugen, nach drei Versuchen die Zeile umformulieren und im Drehbuch nachtragen.
- [ ] Vier Musikstücke mit ACE-Step, ohne Gesang: Karte und Dialoge, Klettern, Stadt bei Abend, Fadengasse. Sie teilen eine Melodie. Dazu die elf Geräusche aus dem Kontrakt des Spielausbaus mit Stoff, Nadel und Knopf als Klangwelt.
- [ ] Sascha hört Besetzung, Musik und Geräusche gesammelt, bevor sie in die Welt kommen.
- [ ] Hochladen, Verweise setzen, Vollprüfung wiederholen.

## Abnahmekriterien

- [ ] Keine Dialogzeile und keine feste Frage fällt auf die Gerätestimme zurück.
- [ ] Aufnahme und angezeigter Text stimmen überein.
- [ ] Mission 1 ist im Vorlesemodus ohne Lesen verständlich und spielbar, abgesehen von den Lesekarten im Memory.
- [ ] Jede Musik läuft drei Minuten ohne hörbare Naht und liegt unter jeder Stimme.

## Report-Back

**Stand 29.12.2026: erzeugt, wartet auf Saschas Hörprobe. Noch nichts hochgeladen, die Welt ist unverändert.**

- 217 Aufnahmen (Dialoge, Zurufe, Fragen, Gegenstände, Gebäude, Jubel- und Entdeckungsszenen, eine Namensprobe) unter `data/themes/nachtatelier/audio/voices/`, Dateiname `<figur>_<hash aus Figur und Text>.mp3`. Besetzung nach [figuren.md](figuren.md#stimmen), `voices.json` erst nach der Freigabe.
- Zwei Musiksätze zu je vier Stücken (die drei Abwandlungen entstehen aus dem Thema des Satzes, damit sie die Melodie teilen) und 18 Geräusche in je zwei Varianten: die elf Ereignisse, zwei Jubel, eine gemeinsame Missionsfeier, vier Entdeckungen.
- Spracherkennung: 18 Aufnahmen bleiben nach drei Nachversuchen unter der Schwelle 0,9. Am schwächsten: Zwirn „Hallo!“, Elian „Dann schreibe ich zurück.“, „Was reimt sich auf Tisch?“.
- Volle Genauigkeit des Sprachmodells nehmen; der Sparmodus (`load_4bit`) liefert deutlich mehr verstümmelte Aufnahmen. Dafür muss ComfyUI den Grafikspeicher freigeben.

**Lücken gegenüber dem Auftrag**

- Sternbedingungen, Sammelziele, Fundorte und Gewinne setzt das Spiel zur Laufzeit zusammen und liest sie mit der Gerätestimme. Dafür gibt es kein Aufnahmefeld; eigene Aufnahmen brauchen eine Änderung am Frontend.
- Ruinentexte der Stadt und Baupläne haben ebenfalls kein Aufnahmefeld.
- Wo eine Zeile oder Frage eine einfache Fassung hat, ist nur diese aufgenommen (ein Feld je Zeile). Im Lesemodus spielt der Vorlese-Knopf dann die einfache Fassung zum ausführlichen Text.

**Nach der Freigabe:** `voices.json` eintragen, hochladen, neuer Entwurf aus Release `1abfae5840f8b34876c3b95081d49c44`, Verweise setzen, Vollprüfung. Hörproben: Artefakt `nachtatelier-hoerprobe.html`.
