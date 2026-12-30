# Phase 5 · Missionen, Aufgaben und Level

## Kontext

[Der gerade Weg](README.md#der-gerade-weg), [Drehbuch](drehbuch.md) · `get_schema` für `mission`, `data_pool`, `sorting`, `memory`, `light_sequence`, `platformer`, `multiple_choice`, `text_input` und `number_line`, jeweils Version 2 · T/`JSON_SCHEMA_REFERENCE.md` mit Zeichen- und Sprungtabelle, `docs/knowledge/lerninhalte-hessen-klasse-1.md`, Level „Dächer“ des Probestücks unter `tools/platformer/levels/`.

## Umsetzung

- [x] Knoten in dieser Reihenfolge: die fünf Hauptmissionen, `kind` `level` oder `special`, „Vier gegen Grau“ als `boss`; die Gassen mit `optional: true` hinter der Hauptmission, die sie öffnet; eine Truhe (`kind: reward`, nur `reward`-Schritte, `optional: true`) mit einem kleinen Rohstoffpaket, das für den Pflichtweg nicht nötig ist. Jeder Knoten bekommt sein Bild aus Phase 3, `x` und `y` bleiben Pflichtfelder ohne Wirkung.
- [x] Datenpools `stoffe` (12 Gegenstände mit Bild und Eigenschaft), `werkzeug` (10 Paare Bild und Wort) und `mengen` (Zahlen 1 bis 10 mit Punktebild, für `meister` bis 20). Antwortbilder mit `krea2-bilder`, ohne Schrift im Bild.
- [x] [Belohnungen und versteckte Szenen](README.md#belohnungen-und-versteckte-szenen) schon in Schritt 1 bis 4 einbauen. Zwei Karten, Fortschrittsnaht, Sternplätze, Romys und Tildas Jubel, Garnschlaufe und Socke sowie die freigeschaltete Bäckergasse mit Knopfsternen und Medaille in der ersten Vorschau zeigen. Dann `preview_draft` und Sascha den Link geben. Rückmeldung einarbeiten, bevor der Rest entsteht.
- [x] Jede Hauptmission über `reward.card_id` mit der vorgesehenen Karte verbinden. Je Gasse und für Mission 5 die Medaille als Erstabschlusspaket über `first_clear_reward_ids` ergänzen. Vorhandene Rohstoffe und das Zahnrad der Fadengasse erhalten. Keine doppelte Vergabe durch Wiederholungspakete.
- [x] Bei allen Hauptmissionen mindestens zwei gewertete Ereignisse nachweisen. Für „Rückenwind“ die Lieferadresse als eigene `multiple_choice` mit `he_gs1_mat_nachbarzahlen` vor dem Klettern ergänzen. Die drei Tore bilden zusammen eine weitere Wertung. Für die freien Gassen ausschließlich den Fundmodus verwenden, je zwei unterschiedliche und mit Hilfe erreichbare Knopfpositionen. Sternzahl und Erfolge getrennt vom Lernstand prüfen.
- [x] Alle acht Feiern und vier Entdeckungen an die vorgesehenen Missionen binden. Hauptweg und Nachspann bleiben frei. Freischaltung, Hinweise, Vergabe und alle fünf Erfolgsbedingungen gegen die endgültigen Missions- und Medienverweise prüfen.
- [x] Übrige Schritte nach dem Drehbuch. `lehrling`: Memory 4 Paare, Lichterfolge bis Länge 4. `meister`: 6 Paare, bis Länge 6. In Mission 5 steht `reveal` mit der bunten Fadengasse nach dem Klettern.
- [x] Acht Level:

| Level | Spalten | Tore | Besonderes |
|---|---|---|---|
| Regale der Werkstatt | 40 bis 50 | 0 | nur laufen, springen, Fäden, der erste Knopf liegt auf dem Weg |
| Wäscheleinen | 70 bis 90 | 1 | eine breite Lücke, die nur mit Schirm geht |
| Hinter der Bühne | 70 bis 90 | 0 | dunkel, die Laterne zeigt Plattformen |
| Dächer der Altstadt | 120 bis 150 | 3 | beide Kräfte, Schnittlinge, Fassaden der Stadt |
| Fadengasse | 60 bis 80 | 0 | völlig grau, wird Haus für Haus bunt |
| Gasse der Bäcker | 60 bis 80 | 1 | frei |
| Kanalufer | 70 bis 90 | 0 | frei, viel Gleiten |
| Uhrturm | 80 bis 100 | 2 | frei, nach oben |

- [x] In jedem Level ein gerader Hauptweg nach rechts. Knöpfe liegen höchstens eine Abzweigung daneben und sind vom Hauptweg aus zu sehen. Vor jedem Tor ein ruhiger Boden. Garn auf dem Hauptweg reicht für den Pflichtweg der Stadt, alles daneben ist Zugabe.
- [x] Fragen an den Toren mit mindestens vier Fassungen je Stufe und genau einem Lernziel. Jede Fassung selbst lösen: eine richtige Antwort, keine zweite denkbare, die Frage verrät sie nicht. Dasselbe gilt für alle ausgelagerten Aufgaben.
- [x] Der Nachspann von Mission 5 besteht aus zwei Dialogen mit eigenem Hintergrund. Der Name der Grauen Nadel fällt nirgends.
- [x] Vollprüfung ohne Blocker, Warnungen im Report-Back begründen.

## Abnahmekriterien

- [ ] Alle neun Schritte spielen in der Vorschau in beiden Stufen mit frischem Spielstand durch, nur über den Hauptknopf. Je Mission 5 bis 9 Minuten.
- [ ] Zwei Durchgänge derselben Mission zeigen verschiedene Aufgaben bei gleicher Geschichte.
- [ ] Jedes Level ist mit Tastatur, mit Finger und allein mit „Hilf mir rüber“ zu schaffen.
- [x] Der Dialogtext entspricht dem Drehbuch, Abweichungen sind dort nachgetragen.

## Report-Back

**Stand 28.12.2026:** Kapitel 1 ist vollständig auf questoria.info veröffentlicht, Release `1abfae5840f8b34876c3b95081d49c44` (privat, Vorgänger `9c537dbdac0c87bb14870de87a9b1698`). Die Vollprüfung des Servers besteht alle fünf Schritte ohne Blocker und ohne Warnungen. Durchspielen übernimmt Sascha im laufenden Betrieb.

**Eingetragen:** fünf Hauptmissionen, drei Gassen und die Truhe, elf Kletterlevel, 14 ausgelagerte Aufgaben (13 mit fünf bis sieben Fassungen je Stufe, das Sortieren zieht aus einem Vorrat), fünf Karten, vier Medaillen, fünf Erfolge, acht Feiern und vier Entdeckungen. Die Bilder liegen im Drive unter `data/themes/nachtatelier/mission/`, ihre Server-IDs in `data/themes/nachtatelier/medien.json`.

**Im Spiel geändert und ausgeliefert:** Ein Dialog darf mit `background` an einem anderen Ort spielen (Nachspann). Ein aufgedeckter Bildstapel ohne Text war unsichtbar und ist es nicht mehr.

**Vergaben beim ersten Abschluss:**

| Ort | Garn | Knöpfe | Zahnräder | Sammelstück |
|---|---|---|---|---|
| Der gesprungene Fingerhut | 30 | 1 + 1 im Level | – | Karte Romy und Zwirn |
| Waschgang Grau | 36 | 1 + 1 im Level | 1 | Karte Tilda und Schaum |
| Takt im Dunkeln | 40 | 1 + 1 im Level | 1 | Karte Elian und Tock |
| Rückenwind | 44 | 1 + 1 im Level | 1 | Karte Jaro und Knurps |
| Vier gegen Grau | 50 | 1 + 1 im Level | 2 | Teamkarte, Goldener Fingerhut |
| Gasse der Bäcker | 30 | 2 im Level | 3 im Level | Goldene Brezel |
| Kanalufer | 34 | 2 im Level | 3 im Level | Schirmkapitänin |
| Uhrturm | 38 | 2 im Level | 3 im Level | Pünktlich genug |

**Abweichungen vom Plan:**

- Kein Vorschau-Halt nach Schritt 4: Sascha hat am 28.12.2026 entschieden, direkt zu veröffentlichen und im Betrieb anzusehen.
- Keine Fragentore in den Leveln, neue Welten bauen ohne sie ([Schema-Referenz](../../../../data/_authoring/JSON_SCHEMA_REFERENCE.md)). Die Fragen stehen als eigene Aufgaben zwischen den Abschnitten. Die Wäscheleinen haben deshalb zwei Level (40 und 48 Spalten), die Dächer drei (48, 56 und 46 Spalten). Die Gassen haben keine Fragen.
- Statt Datenpools tragen die ausgelagerten Aufgaben ihre Fassungen selbst. Persönliche Aufgaben ersetzen später die ganze Aufgabe.
- Zeilen für Atelier und Stadt stehen am Ende oder Anfang der benachbarten Mission, weil Atelier und Stadt keine Dialoge zeigen.
- Mission 4, Mission 5, Kanalufer und Uhrturm verlangen Schirm und Laterne unmittelbar. Die Levelprüfung liest die Kräfte nur aus der Bedingung der Mission selbst. Am Weg ändert das nichts, beide sind dort längst geflickt.
- Vor dem Klang fehlen alle Aufnahmen, die Gerätestimme springt ein (Phase 6).
- Im Level wird jedes Haus der Fadengasse einzeln bunt. Danach zeigt „Farbe an!“ zusätzlich die ganze Gasse. Fenster öffnet niemand.

**Geprüft:** Lint, Typprüfung und Produktions-Build; Pflichtweg der Stadt mit den Regeln des Spiels nachgerechnet; alle neuen Level, Aufgaben und der Nachspann im gebauten Spiel gegen eine nachgestellte Schnittstelle fotografiert (844 × 390, teils hochkant).

**Nicht geprüft:** Durchspielen auf questoria.info in beiden Stufen, Dauer je Mission, Finger und „Hilf mir rüber“ auf einem echten Gerät. Quer liegt der Vorlesen-Knopf leicht auf der Ecke des Aufdeckbilds.
