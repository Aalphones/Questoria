# Oberfläche neu planen: Feedback von Sascha

**Archiviert am 30.12.2026.** Historische Anforderung, Entscheidungen und Screenshots bleiben vollständig erhalten. Die Umsetzung der Oberfläche lief über [Probestück](../2026-12-22_probestueck/README.md), [Spielausbau](../2026-12-24_spielausbau/README.md) und [gemeinsame Stadt](../2026-12-28_gemeinsame-stadt/README.md). Neue Spielmechaniken sind nicht durch die Archivierung umgesetzt; die offenen Themen wurden als Questoria-Entwicklungsvorschläge übernommen, siehe Übergabe am Ende.

Stand 22.12.2026. Erster Schritt daraus ist das freigegebene [Probestück](../2026-12-22_probestueck/README.md), erst danach wird die Oberfläche geplant. Diese Datei bleibt die Vorlage dafür. Auftrag: **Aufbau und Design der gesamten Oberfläche neu planen**, nicht einzelne Stellen ausbessern. Entstanden im Gerätetest von M3 mit der Probewelt Signalhafen auf questoria.info.

## Saschas Worte

- „Außerdem mal wieder komplett überladene ai slop bildschirme! Bitte halte mein feedback fest. Ich möchte in einer separaten session den gesamten aufbau / design etc neu planen!“
- „Und was zur hölle soll diese topbar die einfach IMMER 1/3 des gesamten bildschirms einnimmt auf dem smartphone“
- „Wow ein lahmes rätsel lösen und dann kommt man nicht weiter wegen Dir fehlt: 4 Stein, 2 Glas... Was eine bodenlos langweilige kacke“
- „Meine fresse die alte klingt als würde sie einschlafen beim sprechen.“
- „Abgeschnittene komische charaktere. Was sollen diese komischen leeren Kästen über den antworten? Deadlock bei falscher antwort. Übergroße Gebietskreise und viel zu nah rangezoomt.“

## Was auf den Bildschirmen zu sehen ist

Beobachtungen der Umsetzungssession an Saschas Fotos, keine Lösungsvorschläge.

### Etappenkarte

![Etappenkarte am Desktop](etappenkarte-desktop.png)

- Die Karte ist das Schönste am Bildschirm und wird von drei großen, fast deckenden Kreisen verdeckt. Vom Leuchtturm bleibt ein Schleier, vom dritten Ort fast nichts.
- Die Karte füllt nur die mittleren gut 40 Prozent der Breite, links und rechts ist leere Fläche.
- „Basis“ steht zweimal nebeneinander und meint Verschiedenes: links die Lernstufe dieser Welt, rechts der Knopf zur Basis.
- Der Fortschritt steht doppelt da (Kopfleiste und Infokarte), der Weltname dreifach.
- „1 von 5 Orten“, auf der Karte sind aber nur drei Orte zu sehen.
- „Fortschritt zurücksetzen“ ist der einzige beschriftete Knopf der Infokarte. Der auffälligste Handgriff wirft den Fortschritt weg, was als Nächstes zu tun ist, steht nur als allgemeiner Satz da.
- Die Kopfleiste zeigt rund zehn Dinge gleichrangig nebeneinander, darunter Einstellungen, die man einmal setzt (Vorlesemodus, Ton), und zwei gleich aussehende „i“-Knöpfe.
- Dazu kommen Minikarte ohne Kartenbild, drei Zoomknöpfe und ein Fragezeichen, obwohl die ganze Karte ohnehin sichtbar ist.

### Basis

![Basis am Desktop](basis-desktop.png)

- Die Basis selbst ist rund 180 Pixel breit auf einem Bildschirm von 1915. Der Rest sind Leiste, Kästen und Leerfläche.
- Sechs „i“-Knöpfe auf einem Bildschirm. Erklärt wird über Hinweise statt über die Gestaltung.
- Was für den Ausbau fehlt, steht dreimal untereinander: als Kosten, als „Dir fehlt“ und als Fundorte.
- Der Gebäudename ist abgeschnitten („Hafe…“).
- „Deine Basis ist noch leer“, während die Hafenzentrale auf dem Feld steht.
- Fast alles hat dieselbe Form: beige Pille oder beiger Kasten mit Rand. Knopf, Anzeige und Hinweis sind nicht zu unterscheiden, es gibt keine Hauptsache.
- Der Bildschirm wirkt wie eine Verwaltungsmaske, nicht wie ein Ort im Spiel.

### Dialog und Aufgabe

![Dialog am Desktop](dialog-desktop.png)

![Quiz am Desktop](quiz-desktop.png)

- Der Dialogkasten geht über die ganze Fensterbreite, der Text füllt davon nicht die Hälfte. Der Knopf „Weiter“ liegt am anderen Bildschirmrand, weit weg vom Text.
- Die Figur ist klein und klebt am linken Rand, der Zähler „1 / 3“ ist auf dem Hintergrund kaum zu lesen.
- Die Figur steht wie ausgeschnitten vor dem Hintergrund, Licht und Größe passen nicht zur Szene.
- Das Quiz ist eine Formularkarte vor einer schönen Szene, mit der Szene hat die Aufgabe nichts zu tun.
- Drei Antworten im Raster aus zwei Spalten lassen ein Loch.

### Spielfluss

- Nach der ersten Mission endet der Weg an einer Sperre. Der nächste Zug wäre möglich (Glaswerkstatt bauen, dann „Der Kai“), steht aber nur als Randtext da. Wer die Zentrale antippt, liest stattdessen, was fehlt.
- Die Fundorte nennen Missionen als „noch verschlossen“ und Produktionsgebäude, die noch nicht gebaut sind, ohne zu sagen, was sie öffnet. Aus der Sperre führt kein Knopf zum nächsten Zug.
- Eine Mission aus einem einzelnen Rätsel trägt nicht. Signalhafen ist eine Probewelt, dieselbe Folge aus Rätsel und Materialsperre droht aber jeder echten Welt.

## Was schon behoben ist

Übergangslösungen, die Neuplanung darf sie verwerfen.

- **Kopfleiste auf dem Telefon:** eine Zeile von 56 Pixeln statt 322, der Rest klappt über einen Menüknopf auf. Tablet und Desktop sind unverändert, dort bricht die Leiste je nach Breite weiter auf zwei Zeilen um.
- **Vorlesestimme:** Die Bremse beim Sprechtempo ist entfernt, und das Spiel nimmt die natürlichste deutsche Stimme des Geräts. Wie gut sie klingt, hängt weiter vom Gerät ab. Der Medaillensatz in Signalhafen ist eine Aufnahme der alten Windows-Stimme und klingt unverändert.

- **Stillstand nach falscher Antwort:** Die Rückmeldung lag bei Quiz und Texteingabe über allen Antworten und fing jeden Klick ab. Sie steht jetzt darunter, erst die gelöste Aufgabe legt sich darüber.
- **Leere Kästen über den Antworten:** Bildplätze erscheinen nur noch, wenn die Aufgabe Bilder mitbringt.
- **Abgeschnittene Figuren:** Sie werden eingepasst statt beschnitten. Die Figuren selbst sind unverändert.
- **Gebietskreise und Startzoom:** Die Kreisgröße rechnete mit der Fensterbreite statt mit der Karte und wuchs mit dem Zoom noch einmal. Jetzt höchstens 72 Pixel, solange man nicht hineinzoomt. Karten öffnen sich fast vollständig sichtbar statt formatfüllend, dafür bleibt auf breiten Bildschirmen seitlich Rand.

Nicht mehr einzeln umgebaut wird der Hinweis auf fehlendes Material, er gehört in die Neuplanung.

## Für die Planungssession

**Betroffen:** alle Bildschirme, mindestens Kopfleiste, Etappenkarte, Ortskarte, Basis und Ergebnis. Anmeldung, Profilwahl, Galaxie, Dialog, Aufgaben und Sammlung hat Sascha hier nicht gezeigt, sie gehören zum Auftrag „gesamter Aufbau“ und sind zuerst anzusehen.

**Bestehende Festlegungen, die dafür auf den Tisch müssen:** [docs/design/](../../../design/README.md) erklärt Farben, Schrift und Bildschirmaufbau des Prototyps für verbindlich. Dazu kommen das Vollbildgerüst aus [ADR-017](../../../decisions/017-vollbild-doktrin.md) und die 3D-Basis, die M4 im [Masterplan](../../../planning/QUESTORIA_2_MASTERPLAN.md) vorsieht.

**Von Sascha zu entscheiden:**

1. Reihenfolge, entschieden am 23.12.2026: nach Probestück, Rest von M3 und Nutzerverwaltung (M3a), vor neuen Spielmodi (M3b) und Nachtatelier (M3c). Die Seiten der Nutzerverwaltung entstehen im heutigen Aussehen und werden mit umgestaltet.
2. Bleiben Farben und Schrift des Prototyps, oder steht auch das zur Wahl?
3. Welches Gerät ist der Maßstab, Telefon, Tablet oder Desktop?
4. Bekommt die 2D-Basis ein neues Gesicht, oder wird gleich auf die 3D-Basis aus M4 hin geplant?
5. Vorbilder: Welche Spiele sehen so aus, wie es sich hier anfühlen soll?

## Basisbau: Städtebau gewünscht

Sascha, 23.12.2026: „Ich hatte beim Basis Bau eher an eine Art Sim City Bauerlebnis gedacht.“ Entschieden: Städtebau ist das Ziel. Geplant wird er nach dem Urteil zum [Probestück](../2026-12-22_probestueck/README.md), damit Basis und Missionen ineinandergreifen.

Vorbild ist ein Bild, das wegen fremder Rechte nicht im Repository liegt: eine Low-Poly-Stadt in schräger Aufsicht (laut Bild rund 1600 × 1200 Meter) auf mehreren durch Brücken verbundenen Inseln, mit Straßennetz, Stadtvierteln (Chinatown, Zukunftsviertel, Ökoviertel, gewöhnliches Viertel), Park mit Freizeitpark, Strand, Hafen und Staudamm.

Für die Planung offen: [M4 und M8 im Masterplan](../../../planning/QUESTORIA_2_MASTERPLAN.md) sehen eine 3D-Basis mit Platzieren, Ausbauen und Produktionsketten vor, aber weder selbst gezogene Straßen noch Stadtviertel oder eine wachsende Stadt. Das geparkte Nachtatelier kommt ohne Basis aus. Ob eine Stadt dieser Größe auf dem Telefon flüssig läuft, ist ungeprüft.

## Last War als Spielprinzip

Sascha, 23.12.2026: „Können wir Last War als spielprinzip auch ergänzen?“, mit einem Spielerleitfaden zu Last War: Survival als Anhang. Entschieden: Diese vier Teile gehören in die Neuplanung, zusammen mit dem Städtebau.

- **Trupp und Basis:** eigene Helden in Vorder- und Hinterreihe kämpfen automatisch, der Ausbau der Stadt macht sie stärker. Kreislauf: Kampf bringt Material, Material baut die Stadt, die Stadt stärkt den Trupp.
- **Helden ausbauen:** Stufen, Sterne aus gesammelten Splittern und Ausrüstung, alles erspielt.
- **Tor-Läufer:** der Trupp läuft, wählt Tore wie +10 oder ×2 und räumt Gegner ab. Lässt sich mit Rechenfragen verbinden.
- **Tagesaufgaben:** kleine wechselnde Aufträge mit Belohnung.

Vorrang, Sascha am 23.12.2026: Am wichtigsten ist der Tor-Läufer. Er wird mit der Neuplanung eingeplant, nicht als eigener Plan davor, und steht dort vor den anderen drei Teilen.

Grenzen, aus den Nicht-Zielen in [PROJECT.md](../../../PROJECT.md) und dem [Masterplan](../../../planning/QUESTORIA_2_MASTERPLAN.md): keine Käufe, keine Allianzen, keine Spielerkämpfe, keine Wartezwänge, kein Verlust und keine Strafe bei Abwesenheit. Namen, Helden, Grafik, Level und Musik sind eigene; aus Last War wird nichts übernommen außer dem Spielprinzip.

Für die Planung offen: Kampf und Tor-Läufer brauchen neue Eventtypen. Heldenfortschritt gehört in den Spielstand. Wie die Stadt die Stärke des Trupps bestimmt, ist ungeklärt.

## Heldensammeln als Team-RPG

Sascha, 24.12.2026: „Können wir dieses Spieleprinzip bitte auch hinzufügen?“, mit dem Konzeptvorschlag [Hero Collector Core](../../../planning/2026-12-24_heldensammler/README.md) als Anhang. Gehört in die Neuplanung; noch nicht freigegeben und nicht begonnen.

Figuren sammeln, entwickeln, als Team aufstellen und in rundenbasierten Kämpfen einsetzen. Belohnungen aus Missionen schalten weitere Figuren frei.

Für die Planung offen:

- Das Konzept überschneidet sich mit „Trupp und Basis“ und „Helden ausbauen“ im Abschnitt „Last War“. Dort kämpft der Trupp automatisch, im Konzept wählt der Spieler jede Fähigkeit und jedes Ziel; automatischer Kampf kommt dort erst als späterer Ausbau. Zu klären ist, ob es ein System mit einem Heldenbestand wird und welche Kampfart zuerst kommt.
- Rang gegenüber dem Tor-Läufer, der bisher an erster Stelle steht.

## Verteidigung auf dem Spielfeld (Tower Defense)

Sascha, 23.12.2026: „Können wir das spielprinzip von plants vs zombies auch mit einplanen? Also ein Tower Defense Spiel auf einem Schachbrett.“ Gehört in die Neuplanung.

- **Spielfeld:** ein Raster aus Feldern. Gegner kommen in Reihen von einer Seite und wollen auf die andere.
- **Verteidiger:** der Spieler setzt Figuren mit verschiedenen Fähigkeiten auf freie Felder, sie handeln danach von selbst.
- **Vorrat:** Setzen kostet eine Ressource, die während der Runde nachkommt. Die Entscheidung ist, was jetzt wohin gesetzt wird.
- **Wellen:** Angriffe werden stärker und bringen neue Gegnerarten. Neue Verteidiger werden freigespielt.

Sascha schickte am 23.12.2026 eine Beschreibung des Vorbilds und drei Bildschirmfotos nach (wegen fremder Rechte nicht im Repository). Daraus für die Planung:

- **Raster:** fünf oder sechs Bahnen mit je rund neun Feldern. Das Vorbild zeigt sie quer, der Spieler steht links, die Gegner kommen von rechts.
- **Vorrat:** wird von Hand eingesammelt, eigene Erzeuger-Figuren liefern zusätzlich.
- **Rollen:** Schützen, Blocker und Sofort-Effekte wie Minen oder Bomben. Gegner unterscheiden sich in Tempo, Rüstung und Spezialfähigkeit und verlangen passende Konter.
- **Takt:** Jede Figur hat eine Nachladezeit. Wellen kündigen sich vorher an, ein Balken zeigt den Stand im Level.
- **Bedienung:** Figuren werden aus einer begrenzten Auswahlleiste mit Preis gesetzt und per Schaufel wieder entfernt.
- **Netz:** je Reihe eine letzte Abwehr am linken Rand.
- **Abwechslung:** Schauplätze ändern das Feld, etwa Wasserbahnen, in denen erst eine Unterlage gesetzt werden muss.

Die weiteren Modi des Vorbilds (Rätsel, Minispiele, Überleben, Garten) und sein Händler sind nicht Teil dieser Vormerkung.

Grenzen wie im Abschnitt „Last War“: eigene Namen, Figuren, Grafik, Level und Musik; aus Plants vs. Zombies wird nur das Spielprinzip übernommen. Keine Käufe, keine Wartezwänge.

Technisch ein neuer Eventtyp mit eigener Komponente, Level und Figuren kommen als Content; kein neuer REST-Endpunkt.

Sascha, 23.12.2026: Auf dem Telefon dreht sich das Brett über Breakpoints, unten wird gesetzt, von oben kommen die Angreifer. Das Spiel setzt ganz auf HTML und CSS, ohne Canvas und 3D.

- Gedreht werden die Achsen, nicht das Bild: Die Regeln rechnen in Bahn und Tiefe, erst das Layout legt fest, was davon waagerecht liegt. Figuren bleiben aufrecht, und Drehen des Geräts mitten in der Runde ändert nichts am Stand.
- Fünf Bahnen auf 360 Pixel Breite ergeben rund 70 Pixel je Feld (gerechnet). Ob neun Felder Tiefe samt Auswahlleiste in die Höhe passen, ist am Gerät zu prüfen.
- Die Regeln laufen in TypeScript, HTML und CSS stellen nur dar. Ob das bei vielen Figuren und Geschossen auf dem Telefon flüssig bleibt, ist ungeprüft.

Für die Planung offen:

- Rang gegenüber dem Tor-Läufer, der bisher an erster Stelle steht.
- Eigenständiges Missionsspiel oder mit Trupp, Helden und Stadt aus dem Abschnitt „Last War“ verbunden, etwa Helden als Verteidiger.
- Tiefe des Bretts im Hochformat: alle neun Felder oder weniger.
- Ob man eine Runde verlieren kann. Die geparkten [neuen Spielmodi](../2026-12-22_neue-spielmodi/README.md) kennen beim Jump and Run kein Verlieren.
- Ob Aufgaben den Vorrat füllen, etwa eine gelöste Rechnung.

## Runner: Lauf- und Flugspiel

Sascha, 24.12.2026, mit einem Entwurf: „Können wir dieses spieleprinzip bitte auch hinzufügen bzw das geplante entsprechend erweitern“. Der [Entwurf](../../../planning/2026-12-24_runner-framework.md) ist im Masterplan die Vorlage für M5.

Für die Planung offen:

- Vorschlag, nicht entschieden: Der Tor-Läufer entsteht auf demselben Kern, mit Toren und Trupp als zusätzlichen Streckenobjekten, statt als zweites Laufspiel. Der Entwurf kennt beides noch nicht.
- Der Tor-Läufer steht an erster Stelle, der Runner als M5 erst nach den lebendigen 3D-Welten. Bei gemeinsamem Kern wird der Rang neu festgelegt.
- Ist der Tor-Läufer 3D wie der Runner?

## Lockere Spiele ohne Lernziel

Sascha, 23.12.2026: „Lernen muss nicht immer die Spielhandlung sein. Gerne zwischendrin auch lockere Spiele zum runterfahren und einfach nur spaß haben sowie hand auge koordination oder strategie verbessern“

Gehört in die Neuplanung: Neben den Lernaufgaben gibt es Spiele, die nichts abfragen. Der Befund „Aufgaben stecken in der Spielhandlung“ weiter unten gilt für die Lernaufgaben, nicht für jedes Spiel.

| Zweck | Gebaut oder geplant | Idee oder vorgemerkt |
|---|---|---|
| Runterfahren | Memory | Malen, Suchbild, Erkunden |
| Hand-Auge-Koordination | Pokéball werfen, Jump and Run, Runner | Fangspiel, Zielwerfen, Labyrinth |
| Strategie | keines | Tower Defense, Städtebau, Kartenspiel, Tic Tac Toe |

Für die Planung offen:

- Die geparkten [neuen Spielmodi](../2026-12-22_neue-spielmodi/README.md) verlangen beim Jump and Run 1 bis 5 Fragentore und führen alle drei Spiele als Lernspiele mit Sternen. Für reinen Spaß müssen null Tore möglich sein.
- Vorschlag, nicht entschieden: Die lockeren Spiele sind nie Pflicht, kurz, und Verlieren kostet nichts.
- Vorschlag, nicht entschieden: Malen zuerst, weil dieselbe Zeichenfläche später das Nachspuren von Buchstaben tragen kann.

## Kartenduell nach dem Gwent-Prinzip

Sascha, 23.12.2026: „Bitte auch ein kartenspiel mit vorsehen. Das können wir vom grund prinzip her so gestalten wie gwent. Regeln und karten mit deren effekten kommt dann per konfig und assets.“ Gehört in die Neuplanung.

**Grundprinzip:**

- Der Spieler tritt gegen den Computer an. Jede Seite hat drei Reihen, jede Einheit eine Stärke und eine Reihe.
- Abwechselnd wird eine Karte gelegt oder gepasst. Haben beide gepasst, gewinnt die höhere Summe die Runde, zwei gewonnene Runden gewinnen die Partie.
- Die Handkarten müssen für alle Runden reichen. Wann man passt und was man aufspart, ist die eigentliche Entscheidung.
- Neben Einheiten gibt es Sonderkarten (etwa Wetter) und je Seite einen Anführer, dazu Fraktionen mit eigener Dauerfähigkeit.

**Aufteilung:**

- **Code:** Eventtyp und Komponente, Spielablauf, Computergegner und ein fester Satz von Effektbausteinen, etwa Reihe schwächen, Reihe verdoppeln, stärkste Karte entfernen, Karten ziehen, aus der Ablage zurückholen, gleiche Karten nachholen, unangreifbar, auf die Gegenseite legen.
- **Konfiguration im Content:** Regelwerte (Handgröße, Kartentausch zu Beginn, nötige Rundensiege), Karten mit Stärke, Reihe und Effekten samt Werten, Fraktionen, Decks und Gegner.
- **Assets:** Kartenbilder, Spielfeld, Töne.

Eine Welt kombiniert und parametrisiert vorhandene Effekte frei. Ein Effekt, den die Bausteine nicht hergeben, braucht neuen Code, weil Content keinen ausführbaren Code mitbringen darf ([Nicht-Ziele](../../../PROJECT.md)).

**Vorlage:** `H:\Meine Ablage\U900_Archiv\U901_Gwent`, ein Browser-Nachbau des Minispiels aus The Witcher 3. Er dient zum Nachschlagen: `rules.html` erklärt die Regeln, `javascript/abilities.js` die Fähigkeiten. Übernommen wird nur das Spielprinzip. Name, Karten, Bilder, Texte und Töne sind eigene, weil die Vorlage fremde Marken verwendet.

Technisch ein neuer Eventtyp ohne neuen REST-Endpunkt. Die aktuelle Stärke zeichnet die Komponente über das Kartenbild, weil Effekte sie während der Partie ändern.

Für die Planung offen:

- Sind die Duellkarten die vorhandenen Sammelkarten oder eine eigene Sorte?
- Stellt der Spieler sein Deck selbst zusammen, und gewinnt er neue Karten durch Siege?
- Passen drei Reihen je Seite samt Hand auf das Telefon? Ungeprüft.
- Rang gegenüber Tor-Läufer und Tower Defense.

### Weitere Kartenspiel-Prinzipien: Lorcana, Pokémon, Yu-Gi-Oh

Sascha, 23.12.2026: „Was brauchen wir noch um auch Spielprinzipien wie Lorcana, Yu-Gi-Oh und Pokemon mit dem System abdecken zu können?“

Der oben beschriebene Zuschnitt trägt nur das Reihenduell. Diese Bausteine fehlen:

| Baustein | Inhalt | Lorcana | Pokémon | Yu-Gi-Oh |
|---|---|---|---|---|
| Frei festlegbare Zonen | aktiver Platz, Bank, verdeckte Plätze, Preiskarten, Ablage, verbannt | ja | ja | ja |
| Zugablauf in Phasen | ziehen, vorbereiten, handeln, angreifen, beenden | ja | ja | ja |
| Kosten und Vorrat | Tinte, angelegte Energie, Opfer | Tinte | Energie | Opfer |
| Kartenzustand | mehrere Werte, Schaden, erschöpft, verdeckt, Statuszustände, angelegte und gestapelte Karten | ja | ja | ja |
| Angriff mit Zielwahl | Schadensrechnung samt Schwäche, Angriff auf den Gegenspieler | ja | ja | ja |
| Siegbedingungen | Punktziel, Lebenspunkte, Preiskarten, keine Karte mehr im Deck oder im Spiel | 20 Legendenpunkte | Preiskarten | Lebenspunkte |
| Effekte als Zusammensetzung | Auslöser, Bedingung, Kosten, Ziel, Wirkung, Dauer | ja | ja | ja |
| Reagieren im Zug des Gegners | verdeckte Fallen und Effektketten, die rückwärts abgearbeitet werden | kaum | nein | ja |
| Zufall | Münzwurf, Mischen | Mischen | beides | beides |

Dazu kommen ein Spielfeld je Regelwerk mit Zielauswahl und lesbarem Kartentext auf dem Telefon, ein Computergegner, der mit jedem Regelwerk zurechtkommt, und eine Prüfung für Autoren, die fehlerhafte Karten und Partien ohne Ende findet.

Die Effekte bleiben eine geschlossene Menge von Bausteinen, keine Skriptsprache. Abgedeckt wird das Spielprinzip, nicht jede Karte der Vorbilder; Yu-Gi-Oh lebt besonders von Sonderregeln einzelner Karten.

**Entschieden, Sascha am 23.12.2026:** Von Anfang an wird ein allgemeiner Kartenkern geplant (Zonen, Züge, Aktionen, Auslöser). Das Reihenduell ist sein erstes Regelwerk, nicht ein eigener, nur auf Gwent zugeschnittener Bau.

Vorschlag, nicht entschieden: Die Regelwerke folgen in der Reihenfolge Reihenduell, Lorcana-Prinzip, Pokémon-Prinzip, Yu-Gi-Oh-Prinzip.

## Musik und Geräusche

Sascha, 23.12.2026, zum Befund, dass Welten weder Musik noch Geräusche abspielen können: „Das müssen wir dann auf jeden fall mit einplanen!“ Gehört in die Neuplanung.

**Stand:** Das Content-Format hat kein Feld für Musik oder Geräusche. Vertonte Sprache gibt es; das Probestück erzeugt Klänge und Laufmusik selbst im Browser.

**Zu planen:**

- Felder im Content für Musik je Welt, Gebiet oder Spiel und für Geräusche zu Spielereignissen, samt Medienrolle, Upload per MCP und geschützter Auslieferung.
- Abspielen in der Engine: Schleifen, Überblenden, Lautstärke getrennt für Musik, Geräusche und Sprache, Stummschalten, leiser während gesprochener Zeilen.
- Autorenunterlagen unter `data/_authoring/` mit Formaten, Längen und Lautheit.

**Herkunft:** Archive, lokale Modelle und sparsam Suno oder Gemini, mit Lizenzen in der [Quellenliste](../../../../data/_authoring/ASSET_SOURCES.md). Die lokalen Modelle sind erprobt. Sascha, 23.12.2026, zu den Proben: „Ok die sind alle geil! Das werden wir in zukunft auf jeden fall so machen für alle spiele!“ Standard ist damit die lokale Erzeugung (Skill [`audio-erzeugen`](../../../../.claude/skills/audio-erzeugen/SKILL.md)).

## Auftrag erweitert: das ganze Spiel, nicht nur die Oberfläche

Sascha, 22.12.2026: „Ich möchte ein Gesamtspielerlebnis haben das wirklich spaß macht zum spielen. Vom Gesamtprogress der Basisprogression und so weiter. Prüfe vorher mal was ein gutes spiel wirklich ausmacht bevor du mir noch mehr halbgare kacke ablieferst.“

Die fünf Entscheidungen oben sind damit nachrangig. Zuerst steht fest, was der Spieler tut und warum er weiterspielt, danach folgen Bildschirme.

### Was gute Spiele ausmacht

| Merkmal | Beleg | Stand bei uns (Signalhafen) |
|---|---|---|
| Man entscheidet selbst und wird spürbar besser | Autonomie und Kompetenz hängen je für sich mit Spaß und Weiterspielen zusammen ([Ryan, Rigby, Przybylski 2006](https://www.doi.org/10.1007/S11031-006-9051-8), Befragungen, kein Ursachenbeweis) | Ein einziger Pflichtweg, jedes Gebäude höchstens einmal, der Bauplatz hat keine Wirkung |
| Zwei Schleifen füttern sich gegenseitig | Dave the Diver: tagsüber tauchen, abends bewirten. Der erste Prototyp mischte beides und trug nicht, erst die Trennung half ([Interview](https://gamedeveloper.com/design/dave-the-diver)) | Mission gibt Material, Basis gibt nur ein offenes Tor zurück |
| Ausbau verändert das Spielen selbst | Bessere Ausrüstung öffnet tiefere Gebiete (Dave the Diver, [Besprechung](https://www.avclub.com/dave-the-diver-review-gameplay-loop-roguelike-fish-restaurant-management)) | Gebäude können laut Format nur produzieren, Lager vergrößern oder Bedingung sein. Keines ändert eine Mission |
| Ein Ziel, das man will, nicht nur eine Zahl | SimCity BuildIt: guter kurzer Takt, langfristig wenig Anreiz ([Analyse](https://deconstructoroffun.com/blog//2015/02/simcity-buildit-nice-town-but-would-you.html), zum Teil nur als Zusammenfassung gelesen) | Nach dem Ausbau stehen alle Vorräte auf 0, es gibt nichts, worauf man spart |
| Eine Idee je Abschnitt: sicher zeigen, steigern, überraschend drehen, abschließen | Super Mario 3D World ([Engadget](https://www.engadget.com/2015/03/17/super-mario-3d-world-design/)) | Eine Mission ist ein kurzer Dialog und genau eine Frage |
| Der Spaß kommt sofort | [Roblox-Leitfaden](https://create.roblox.com/docs/production/game-design/onboarding): schnell zum Spaß, kurze, mittlere und lange Ziele sichtbar machen | Erst Text, dann Frage, dann Materialsperre samt zwei Minuten Wartezeit |
| Aufgaben stecken in der Spielhandlung | Kinder spielten die Fassung mit eingebautem Rechnen in freier Zeit siebenmal so lange ([Habgood, Ainsworth 2011](https://nottingham-repository.worktribe.com/output/23577510/motivating-children-to-learn-effectively-exploring-the-value-of-intrinsic-integration-in-educational-games)) | Die Frage steht als Formular vor der Szene |

### Was das für die geparkten Pläne heißt

- Jump and Run bringt die fehlende Handlung, schließt aber „Gesammeltes als Material für die Basis“ aus. Die Schleife bliebe offen.
- Das Nachtatelier ist ohne Basis und ohne Rohstoffe geplant, obwohl die Geschichte beides anbietet: reparierte Dinge verleihen Kräfte, das Atelier ist der Ort dafür.
- Ohne Kursänderung entstünden also wieder Teile, die nicht ineinandergreifen.

## Urteil über das Probestück: ausbauen (24.12.2026)

Ausgeplant am 24.12.2026 im [Spielausbau](../2026-12-24_spielausbau/README.md), dort steht auch der freigegebene Entwurf der neuen Oberfläche.

Diese Stelle gilt für alle Pläne: was aus dem [Probestück „Dächer der Altstadt“](../2026-12-22_probestueck/README.md) weitergilt und was nicht. Sascha hat auf questoria.info bis ins Atelier gespielt und „ausbauen“ gewählt.

**Gilt weiter**

- Springen und Sammeln, und dass dabei die Farbe zurückkommt: beides hat Sascha als das Beste genannt.
- Gerader Weg. Sascha: „wusste nicht ganz wo es danach weiter ging und hatte dann keine lust mehr. Level geradliniger designen damit es nicht zu verwirrungen kommt“. Entschieden: Die Ateliertür führt direkt an den neuen Ort und vom Ort direkt zurück. Noch nicht gebaut.
- Bewegung „flott“ und die Bausteine unter `frontend/src/app/features/events/platformer/`.

**Gilt nicht**

- Nach dem Atelier selbst zum neuen Ort zurücklaufen, mit nur einem kurzen Kamerablick als Hinweis.

**Nicht belegt**

- Turm, Hof und Schluss: so weit ist Sascha nicht gekommen. Die Wahl im Atelier hat Sascha nicht bewertet. Ob das Kind gespielt hat, ist nicht festgehalten.

## Übergabe der offenen Themen (30.12.2026)

Die nachfolgend genannten Questoria-Entwicklungsvorschläge sind eingereicht, nicht als umgesetzt oder freigegeben markiert. Die historischen Details oben und die vier Original-Screenshots bleiben erhalten.

- Last-War-artiger Tor-Läufer (P1), Heldensammler als Team-RPG, Lauf- und Flug-Runner, Lane Tower Defense, allgemeiner Kartenkern mit Reihenduell als erstem Regelwerk, RC-Mini-Rallye sowie Living 3D Worlds und Tagesaufgaben.
- Adaptive Lernprofile, persönliche Aufgabensätze, gemeinsame Asset-Bibliothek und Lexoria/Numeria wurden ebenfalls als Vorschläge eingereicht. Ihre Detailpläne bleiben unter `docs/planning/`.
- Malen, lockere Spiele ohne Lernziel und weitere schon erfasste Spielideen bleiben mit den vorhandenen Vorschlägen zur Kreativmechanik, Partiewelt, Interaktion und den allgemeinen Lernmechaniken verknüpft; keine separaten doppelten Engines aus den alten Notizen.
- Feedback zu Bedienung, Spielfluss und Bildsprache ist eine historische Referenz für künftige Weltgestaltung. Archivierung bedeutet nicht, dass die Qualität jedes späteren Releases bereits abgenommen wurde.
