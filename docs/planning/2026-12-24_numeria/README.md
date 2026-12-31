> **Einordnung (24.12.2026):** Erstes Gebiet ausgeplant am 28.12.2026 im [Plan der Schwesterwelten](../../archive/2026-12/2026-12-28_schwesterwelten/README.md). Geplant wird separat nach Abschluss der laufenden Umsetzung: [Nutzerverwaltung](../../archive/2026-12/2026-12-22_nutzerverwaltung/README.md) (M3a), [Spielausbau](../../archive/2026-12/2026-12-24_spielausbau/README.md) (M3b), [Nachtatelier, Kapitel 1](../../archive/2026-12/2026-12-22_nachtatelier-kapitel-1/README.md) (M3c) und [Persönliche Aufgaben](../../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md). **Parallel mit Lexoria:** Beide Schwesterwelten ([Lexoria](../2026-12-24_lexoria/README.md) und Numeria) sollen direkt nach der laufenden Umsetzung soweit möglich parallel entstehen — gemeinsame Audio-/MCP-Basis einmal bauen, Weltinhalte und die jeweiligen neuen Eventtypen getrennt.
>
> **Vor der Detailplanung abgleichen:** `dialog`, `image_search`, `multiple_choice`, `reveal`, `number_line` und `reward` existieren bereits in `EVENT_TYPES`; neu sind `split_tray`, `ten_frame_dock` und `mirror_tiles`. [Spielausbau](../../archive/2026-12/2026-12-24_spielausbau/README.md) bringt den Abspiel-Knopf (`read-aloud-button` mit 44 px statt der hier genannten 48 px, Phase 1/4), `light_sequence` (Phase 14) sowie Musik und Geräusche (Phase 15). Die hier vorgeschlagene adaptive MCP-Schleife (`get_skill_evidence` / `propose_learning_plan`) überschneidet sich mit dem freigegebenen Plan [Persönliche Aufgaben](../../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md) (`get_learning_results` / `save_task_set` samt dynamischem `question_audio_path`). Das Schwesterkonzept liegt unter [Lexoria](../2026-12-24_lexoria/Lexoria.md).

# Numeria – Die letzte Fahrt der Abendfähre

**Questoria · Weltkonzept · Mathematik, Klasse 1 · Entwurf**

## Was das Kind erlebt

„Siehst du die Lichter am anderen Ufer? Da warten unsere Gäste.“ Tiko, ein kleiner Werkstattroboter, hält eine einzelne Laterne hoch. Beim Bruch des Zahlenkerns sind die Versorgungswege zwischen sechs Inseln ausgefallen. Heute soll zum ersten Mal wieder die Abendfähre fahren. Das Kind entscheidet, welche Mannschaft es zuerst unterstützt.

Auf der Karte läuft eine goldene Leitung von der Weide bis zum Hafen. Nach jeder Reparatur fließt an genau dieser Stelle wieder Licht. Bei der letzten Fahrt sieht das Kind alle eigenen Bauwerke vom Wasser aus. In der Kajüte liegt eine Flaschenpost aus [Lexoria](../2026-12-24_lexoria/Lexoria.md). Beide Welten funktionieren unabhängig, auch ohne Lesekenntnisse.

**Spielregel:** Jede Zahl benennt etwas, das sich verändert. Wenn drei Tiere aussteigen, sind drei Plätze frei. Das Kind kann seine Vermutung am Ergebnis prüfen. Tiko zeigt einen Lösungsweg erst auf Wunsch. Kein Countdown, keine verlorenen Leben.

## Sterne, Laternenkarten und Medaillen

**Verbindlich ab der ersten Fahrt.** Tiko zeigt vor dem Start die nächste Laternenkarte und erklärt, wie sie zu gewinnen ist. Auf der Landkarte füllt sich die goldene Leitung als Balken für die zwölf Hauptmissionen. Daneben stehen die bisher gewonnenen Sterne von 36. Jeder Ort zeigt die besten Sterne der Mission, das nächste Sammelziel und einen Lautsprecher. Während der ganzen Mission bleiben ein Balken mit erledigten Aufgaben, drei Sternplätze für die bisherige Bestleistung und das Kartenmotiv sichtbar, auch in Dialogen. Tiko erklärt die Symbole auf Wunsch. Die Anzeige lässt Zahlenstrahl, Punktfelder und Antwortflächen frei.

Für jede Mission gelten die [gemeinsamen Stern- und Vergaberegeln](../../../data/_authoring/README.md#sterne-fortschritt-und-sammelziele). Bei „Die verstreute Herde“ zählen Lämmer finden, Anzahl wählen, die Menge nach dem Umstellen vergleichen und Stall finden. Wer alle vier Aufgaben beendet, bekommt mindestens einen Stern. Zwei oder drei auf Anhieb richtige Aufgaben ergeben zwei Sterne, alle vier ergeben drei Sterne. Die Suche zählt für die Spielsterne, für das Zahlverständnis zählt sie nicht. Mehrmaliges Anhören bleibt kostenlos. Tiko zeigt nach dem Speichern die neue Karte, die Sterne dieses Laufs und den nächsten erreichbaren Gewinn.

**Bildaufträge für das Werkstattbuch.** In jeder Zeile gehört das erste Motiv zur ersten Mission des Gebiets und das zweite zur zweiten. Jede Mission vergibt beim ersten Abschluss ihre Laternenkarte. Die zweite Mission setzt die erste voraus und vergibt zusätzlich die Gebietsmedaille. Hilfe genügt auch dafür. Die Reihenfolge zwischen Mine und Tempel bleibt frei.

| Gebiet | Erste Laternenkarte | Zweite Laternenkarte | Medaille |
|---|---|---|---|
| Zählwiesen | Vier Lämmer im Laternenlicht | Die leuchtende Stalltür | Schäferglocke |
| Kristallminen | Die beiden Kristalllampen | Licht im Stollen | Kristallkrone |
| Brückental | Die letzte Planke | Die beleuchtete Rückfahrt | Brückenbogen |
| Formentempel | Das gedrehte Mosaik | Das gespiegelte Segel | Spiegelkompass |
| Händlermarkt | Zwei volle Kisten | Der goldene Fährschein | Marktwaage |
| Uhrwerkstadt | Die Hafenuhr | Die Abendfähre unter Lichtern | Anker der Abendfähre |

Beim Bau zwölf Kartenbilder und sechs eigene Medaillensymbole nach den [Medienvorgaben](../../../data/_authoring/ASSET_REQUIREMENTS.md#basis-und-belohnungen-in-v2) erzeugen und verknüpfen. Namen, Fundorte und Vergaben einsprechen. Die Sammlung zeigt freie Plätze mit hörbarem Fundort. Bei einer Wiederholung bleibt die goldene Leitung auf dem erreichten Stand. Die Fähre fährt auch ohne volle Sternzahl.

## Jubel und Easter Eggs

Nach „Die verstreute Herde“ macht Tiko einen steifen Robotertanz. Vier Lämmer machen ihn nach. Beim letzten Schritt schwenken alle nach links, nur Tiko nach rechts. Er prüft seine Füße, tauscht die beiden Schuhkappen und tanzt weiter. Beim ersten Abschluss jeder weiteren Mission übernimmt Tiko die Bewegung aus dem Gebiet. Für einen neuen persönlichen Sternrekord kommt eine Drehung hinzu. Bei einer Wiederholung winkt er mit der Laterne. Beim Gebietsabschluss tanzt er mit der neuen Medaille. Die [gemeinsamen Regeln](../../../data/_authoring/README.md#erfolgsanimationen-und-easter-eggs) gelten auch mit Hilfe.

### 🥚 Easter Eggs (Spoiler für Autoren)

Nach der ersten Mission jedes Gebiets ist auf der Ortskarte ein ungewöhnliches Detail zu sehen. Antippen oder per Tastatur aktivieren. Nach der Pointe kehrt das Detail in seine Ausgangslage zurück. Die Szene bleibt auch nach der letzten Fahrt wiederholbar.

| Gebiet | Tanz zum Gebietsabschluss | Auffälliges Detail zum Entdecken | Was passiert |
|---|---|---|---|
| Zählwiesen | Die Lämmer tanzen mit Tiko in einer Reihe. | Lamm mit winziger Schlafmütze | Es zählt die anderen Lämmer mit dem Huf, schläft im Stehen ein und kippt weich in die Wolle der Nachbarn. |
| Kristallminen | Tiko jongliert zwei Lichtkugeln im Takt. | Kristall mit aufgemalten Augen | Tiko schaut hinein. Sein Spiegelbild winkt. Tiko hält beide Hände hinter den Rücken. Es winkt weiter. |
| Brückental | Tiko steppt über die frisch gelegten Planken. | Eine Planke mit Schnürsenkeln | Die Planke steigt aus der Brücke, bindet sich die Schuhe und springt zurück. Tiko steht höflich an. |
| Formentempel | Tiko und sein Schatten tanzen spiegelverkehrt. | Runde Ecke am quadratischen Stein | Ein Kreis zwängt sich in die quadratische Öffnung. Auf der anderen Seite kommt er als Würfel heraus und versucht zu rollen. |
| Händlermarkt | Tiko balanciert zwei Körbe und wippt auf einem Bein. | Winzige Waage mit einer Feder | Tiko legt die Feder auf die Waage. Ein Elefant auf der Gegenseite schwebt hoch und zieht den Bauch ein. |
| Uhrwerkstadt | Tiko tanzt an Deck. Die Gäste schwenken ihre Laternen. | Zweite, winzige Kapitänsmütze | Unter der Mütze sitzt eine Ente am Steuerrad. Tiko salutiert. Die Ente übergibt das Steuer einem noch kleineren Küken. |

Beim Bau je Zeile Tanz, antippbares Detail, Reaktion, ruhiges Schlussbild und passende Geräusche nach den [Medienvorgaben](../../../data/_authoring/ASSET_REQUIREMENTS.md#erfolgsanimationen-und-easter-eggs) erstellen. Auf den Zählwiesen zuerst den Tanz mit Hilfe überspringen, das Schlaflamm auf der Karte stumm entdecken und erneut auslösen. Sterne und Laternenkarte bleiben unverändert.

## Landkarte und zwölf Hauptmissionen

Die erste Mission eines Gebiets führt ein Werkzeug ein. Die zweite setzt es für einen neuen Zweck ein. Nach den Wiesen öffnen sich Mine und Tempel parallel. Das Tal führt zum Markt. Die Uhrwerkstadt verbindet die Wege. Unterstützung zählt für die Reise, selbstständiges Lösen für den Lernstand.

| Gebiet | Erster Auftrag | Zweiter Auftrag und bleibende Spur | Beobachtbares Lernziel |
|---|---|---|---|
| Zählwiesen | **Die verstreute Herde** – jedes Lamm einmal antippen und die Anzahl benennen | **Die Stallgasse** – Schilder am Zahlenweg ergänzen. Die Tiere ziehen ein. | Mengen bis 5 direkt oder strukturiert erfassen, bis 10 zählen, Ziffern und Nachbarn zuordnen |
| Kristallminen | **Zwei Lampen** – acht Kristalle auf zwei Schalen verteilen | **Die Reserve** – bei zehn Plätzen eine verdeckte Teilmenge bestimmen. Der Stollen leuchtet. | Zerlegungen finden, ergänzen, Gesamtmenge erhalten |
| Brückental | **Plankenpost** – Lieferungen zusammenlegen, dann beschädigte Bretter entfernen | **Die Rückfahrt** – aus Rest und Verbrauch die Startmenge rekonstruieren. Die Brücke bleibt offen. | Plus und Minus bis 10 deuten, Umkehraufgaben nutzen |
| Formentempel | **Der schiefe Plan** – gedrehte Formen nach Merkmalen sortieren | **Spiegelsegel** – ein halbes Muster ergänzen. Das Segel erscheint auf der Fähre. | Kreis, Dreieck, Rechteck und Quadrat erkennen, Lage, Muster und Achsensymmetrie nutzen |
| Händlermarkt | **Die Doppelkiste** – zwei gleiche Reihen packen und gerecht halbieren | **Der Fährschein** – 7 Euro auf zwei Wegen passend bezahlen. Der Markt öffnet. | Mengen bis 20 bündeln, verdoppeln und halbieren, Münzwerte von Münzanzahl unterscheiden |
| Uhrwerkstadt | **Der Fahrplan** – volle Stunden zuordnen und Fahrgastzahlen als Säulen vergleichen | **Alle an Bord** – 8 und 5 Gäste auf zwei Zehnerdecks verteilen, später 4 aussteigen lassen. Die Fähre fährt. | Zeit und Daten lesen, über 10 rechnen und 13 − 4 als Handlung erklären |

**Voraussetzungen.** Eins-zu-eins-Zuordnung vor verdeckten Mengen. Zerlegung der 10 und Bündelung vor Zehnerübergängen. Geometrie bleibt unabhängig vom Rechentempo zugänglich. Im Werkstattbuch darf das Kind Ziffern auf Papier nachschreiben und seinen Rechenweg erzählen. Ohne Beobachtung gibt es dafür keine automatische Bewertung.

## Vertonung und Bedienung ab dem ersten Schultag

**Verbindlich für jede Szene und jeden neuen Eventtyp.** Das Kind muss den gesamten Weg vom Einstieg bis zur Belohnung ohne Lesekenntnisse bedienen können. Jeder Dialogbeitrag, Auftrag, Hinweis, Fehlertext, Erfolg und jede beschriftete Auswahl erhält eine eigene deutsche Sprachaufnahme. Auch Kartenbeschriftungen und Menüpunkte sind hörbar. Kein reiner Text als Rückfalllösung.

- Nach dem ersten bewussten Start per großem Lautsprecher mit animierter Hand spielt jede neue Dialogzeile und Aufgabenanweisung automatisch einmal. Keine überlappenden Stimmen. Das Kind bestimmt, wann es weitergeht.
- **Direkt am jeweiligen Text** sitzt ein dauerhaft sichtbarer Lautsprecher-Button, mindestens 48 × 48 CSS-Pixel. Er bleibt beim Umbruch am Textblock. Antippen startet genau diese Passage von vorn und beendet die bisherige Wiedergabe. Erneut hören kostet nichts, wählt keine Antwort aus und verändert weder Fortschritt noch Hilfestufe.
- Bei Antwortkarten liegen Anhören und Auswählen auf getrennten Flächen. Aktive Wiedergabe sichtbar markieren. Tastaturbedienung und zugängliche Namen vorsehen. Nach Szenenwechsel stoppt die alte Stimme. Beim Fortsetzen ist die aktuelle Passage erneut hörbar.
- Kurze Sätze, ein Auftrag je Schritt. Eine Hand demonstriert die erste Geste an einem anderen Beispiel. Symbol, Form und Bewegung ergänzen den Ton. Bei fehlendem Clip erneut laden und eine vertonte Ersatzaufgabe anbieten. Hörabhängige Aufgaben ohne Ton aus der Wertung nehmen.
- **Technischer Ausbau:** Gemeinsame Angular-Komponente für Text und Wiedergabe. Pro Passage stabile Text-ID, Sprachfassung, Sprecher, Transkript und freigegebenes Voice-Asset im Release verknüpfen. Varianten nur als vollständige Text-Ton-Paare ziehen. Ein Prüflauf sperrt unvollständige oder veraltete Zuordnungen vor Freigabe. Die Medienrolle `voice` allein garantiert diese Bedienung noch nicht.
- **Abnahmetest:** Mit verdeckter Schrift navigieren, Dialog und Aufgabe je zweimal anhören, eine Option vorlesen lassen und erst danach auswählen. Kein automatischer Seitenwechsel, keine Doppelstimme, keine ungewollte Antwort. Bei Lesezielen darf die Schrift selbst Teil des Rätsels sein. Das Anhören des Zielworts ermöglicht den begleiteten Weg.

**In Numeria** werden auch Ziffern, Rechenzeichen, Geldbeträge und Uhrzeiten auf Wunsch ausgesprochen. Bei „Zeige die 4“ zählt das Anhören der Ziffer als Zeichenhilfe. Das Wiederholen des gesprochenen Auftrags bleibt neutral. Beim Zählen sagt der Clip „Wie viele Lämmer siehst du?“ und verrät keine Anzahl.

## Erste spielbare Episode mit vorhandenen Events

**Die verstreute Herde · etwa vier Minuten.** Produktion mit zwei Weidebildern, einem Stallbild, Tiko-Porträt, eingesprochenen Aufträgen und einer Karte. Die folgende Regie ist kein importierbares JSON.

1. `dialog` – Tiko bittet um Hilfe. „Hol die Lämmer zum Stall. Die großen Schafe bleiben hier.“
2. `image_search` – vier Lämmer zwischen zwei erwachsenen Schafen finden. Getroffene Tiere klar markieren. Das misst Suchverhalten, noch kein Zahlverständnis.
3. `multiple_choice` – „Wie viele Lämmer sind es?“ Zeige 3, 4 und 5 als Ziffern mit Punktfeldern. Bei Unsicherheit ordnet Tiko jedem Lamm einen Platz zu.
4. `reveal` und `multiple_choice` – dieselben vier Lämmer stehen nun weit auseinander. „Sind es noch genauso viele?“ Die zweite Auswahl prüft die Mengenkonstanz.
5. `number_line` – Stall 4 auf dem Weg von 0 bis 10 auswählen. Bei motorischen Schwierigkeiten die Ziffer alternativ antippen lassen.
6. `reveal` und `reward` – die Stalltür öffnet sich. Tiko schenkt dem Kind „Vier Lämmer im Laternenlicht“. Er zeigt die nächste Laternenkarte und die Schäferglocke für „Die Stallgasse“. In der nächsten Episode leuchtet der Stall im Hintergrund.

Für die erste Fassung genügen feste Bildfolgen und vorbereitete Varianten. `generate` zieht später zusammengehörige Datensätze aus einem geprüften Pool. Bild, Zielmenge, Lösung und Ton bleiben als Einheit erhalten. `compose` kann Werte verbinden. Eine frei veränderbare Landschaft ist dafür nicht erforderlich.

## Neue Spielmechaniken

Die folgenden Namen sind Vorschläge für Angular-Events. Für alle gilt die Folge **ausprobieren → bestätigen → Wirkung ansehen → bei Bedarf korrigieren**. Ziehen und Antippen von Quelle und Ziel sind gleichwertig. Vor dem Bestätigen darf beliebig umgebaut werden.

### 1. `split_tray` · Die Kristallschalen

- **Regel.** Acht Steine liegen links. Tippen verschiebt einen Stein in die andere Schale. Beide Lampen reagieren sofort. „Beide Lampen brauchen Strom. Finde zwei verschiedene Aufteilungen.“
- **Konfiguration.** Gesamtzahl, Startverteilung, Mindestfüllung je Schale, sichtbare Zähler, Zahl der gesuchten Lösungen und Umgang mit Spiegelpaaren. Bei gleichwertigen Schalen zählen 3 + 5 und 5 + 3 einmal.
- **Prüfung.** Jeder Stein gehört genau einer Schale. Bei 4 + 4 akzeptiert Tiko die Lösung. Bei einer Wiederholung zeigt er das gespeicherte Paar und fragt, was passiert, wenn ein Stein wandert. Später wird eine Schale verdeckt und die fehlende Menge zuerst vorhergesagt.
- **Grenzfall.** Null ist zulässig, wenn eine Lampe ausgeschaltet sein darf. Vor Missionsstart prüfen, ob genügend verschiedene Lösungen existieren. Übergangslösung mit Bildern möglicher Paare und `multiple_choice`.

### 2. `ten_frame_dock` · Zwei Zehnerdecks

- **Regel.** Zwei Decks mit je zwei Fünferreihen. Auf Deck eins sitzen acht Gäste. Fünf warten am Kai. Das Kind setzt erst zwei, dann drei oder verteilt frei. Es liest die Gesamtzahl ab und sagt voraus, was nach vier Ausstiegen bleibt.
- **Konfiguration.** Startbelegung, Zu- oder Abgänge, sichtbare Fünferstruktur, Vorhersage vor oder nach der Handlung. Gesamtzahl immer zwischen 0 und 20.
- **Prüfung.** Jede verlustfreie Belegung mit 13 Gästen ist gültig. Ein volles Deck ist eine hilfreiche Strategie. Freie Verteilung bleibt richtig. Bei 12 als Antwort zeigt Tiko die fünf Neuankömmlinge erneut. Danach löst das Kind 9 + 4 mit Gepäckstücken.
- **Auswertung.** Ergebnis, selbst gewählte Bündelung und eingeblendete Hilfe getrennt speichern. Eine erzwungene Bündelung liefert keinen Nachweis für eigene Strategiewahl. Ersatz durch schrittweise aufgedeckte Standbilder.

### 3. `mirror_tiles` · Die Segelwerkstatt

- **Regel.** Links einer senkrechten Naht liegen drei gemusterte Stoffstücke. Rechts setzt das Kind passende Gegenstücke auf ein Raster. Ein zweites Tippen entfernt ein Stück.
- **Prüfung.** In einem sechs Felder breiten Raster mit Spalten 1 bis 6 passt Spalte 2 zu 5. Zeile und Stoffmuster bleiben gleich. Ein Probefalten deckt Abweichungen auf, ohne sie zu korrigieren. Erst später waagerechte Achsen verwenden.
- **Varianten.** Rastergröße, Achse, Zahl der Teile und sichtbare Hilfslinien. Muster zusätzlich zu Farben verwenden. Ersatz durch Auswahl des korrekt gespiegelten Segels.

## Adaptive Regie und MCP

**Bestehend:** Die [Questoria-Architektur](https://github.com/Aalphones/Questoria/blob/master/AGENTS.md) legt Spielregeln in den Browser. MCP dient der Autorenarbeit an Entwürfen. Die folgenden Lernfunktionen sind ein Ausbauvorschlag. Die Welt benötigt keine dauerhafte Verbindung zu einem Sprachmodell.

**Pro bestätigtem Versuch** erfasst der Client pseudonymisiert Kompetenz, Aufgabenvariante, Zahlenraum, Darstellung, erste Antwort, Hilfe und Ergebnis. Bewegungen beim Sortieren sind keine Fehlversuche. Spielstand und Lernnachweis bleiben getrennt.

| Beobachtung | Nächster Zug | Spätere Probe |
|---|---|---|
| Zählt richtig, verwechselt Ziffern | Menge beibehalten, Punktfeld und Ziffer paaren | Dieselbe Ziffer mit anderen Gegenständen finden |
| 8 + 5 scheitert zweimal trotz korrektem Zählen | Nur die beiden freien Plätze hervorheben. „Wie viele passen noch auf dieses Deck?“ | 9 + 4 ohne Markierung |
| Löst drei verschiedene Beispiele ohne Hilfe | Eine Hilfe ausblenden oder Zahlenraum erweitern | Beim nächsten Besuch eine unbekannte Situation anbieten |
| Vertippt sich am Zahlenstrahl | Größere Ziele oder Auswahl anbieten | Zahlenraum unverändert lassen |

Diese Schwellen sind Startwerte. Bei wenig Evidenz bleibt der Lernstand offen. Ein späterer selbstständiger Transfer zählt stärker als wiederholtes Lösen derselben Szene.

**Vorgeschlagener MCP-Ablauf.** Nach Missionsende liest ein autorisierter Agent über `get_skill_evidence` zusammengefasste Ergebnisse und schlägt über `propose_learning_plan` Kompetenz, Darstellung und geprüfte Varianten für die nächste Fahrt vor. Ein ereignisgesteuerter Dienst muss ihn aufrufen. Der Client prüft Voraussetzungen und Grenzen. Bei Ausfall greift die lokale Auswahl. Keine persönlichen Rohdaten, keine Release-Änderung pro Kind.

## Baufolge und Abnahme

1. Zählwiesen mit festen Ereignissen bauen. Ohne Schriftkenntnisse müssen Auftrag, Wiederholung und Abschluss verständlich sein.
2. Kristallschalen als erstes neues Event erproben. Bei acht Steinen und zwei befüllten, gleichwertigen Schalen müssen genau vier Lösungen möglich sein.
3. In der Herde alle drei Sternwerte erspielen. Während der Stallgasse unterbrechen und fortsetzen. Nach beiden Missionen stehen zwei von zwölf erledigten Missionen, zwei Karten und eine Schäferglocke im Werkstattbuch. Auch mit Hilfe gelingt die Vergabe. Nach Wiederholung bleiben Bestwert und Sammlung erhalten. Den späteren Transfer weiterhin anbieten.
4. Erst danach Decks und Segel ergänzen. Der Abschlusstest gelingt, wenn das Kind die Gästezahl in einer neuen Szene vorhersagt und die Fähre auch mit Unterstützung ablegen kann.
