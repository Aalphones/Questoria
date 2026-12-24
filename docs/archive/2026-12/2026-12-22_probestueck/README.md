# Probestück: Dächer der Altstadt

Stand 22.12.2026, freigegeben. **Abgeschlossen am 24.12.2026, Urteil: ausbauen.** Start nach M3 Phase 17, vor M3 Phase 18, Nutzerverwaltung, neuen Spielmodi und Nachtatelier.

Ziel: Zehn Minuten Spiel, die für sich Spaß machen und in denen alles ineinandergreift. Sascha spielt sie auf dem Telefon und entscheidet danach, ob Questoria in diese Richtung ausgebaut wird. Grundlage sind [Feedback und Befund](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md).

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| P1 | [Laufen und Springen, Probe mit dem Daumen](phase-1-bewegung.md) | heikel | fertig |
| P1b | [Items, Stoffknöpfe und Musik](phase-1b-items.md) | standard | fertig, Klang nicht eigens bestätigt |
| P2 | [Dächer, Farbe und zwei Kräfte](phase-2-daecher.md) | heikel | fertig |
| P3 | [Das Atelier und die Wahl](phase-3-atelier.md) | standard | ausgeliefert, nicht auf dem Telefon |
| P4 | [Bilder, Ton und Stimmen](phase-4-ausstattung.md) | standard | ausgeliefert, im Spiel nicht abgenommen |
| P4b | [Private Bilderwelt](phase-4-ausstattung.md#report-back) | standard | fertig, Anzeige angemeldet ungeprüft |
| P5 | [Spielen und entscheiden](phase-5-entscheidung.md) | standard | fertig: ausbauen |

Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md), [AGENTS.md](../../../../AGENTS.md) und die dort genannten Konventionen. A steht für `frontend/src/app/`.

## Von Sascha entschieden (22.12.2026)

- Kern der Missionen ist Klettern und Entdecken in 2D, Welt ist das Nachtatelier.
- Es soll Kind (Klasse 1) und Erwachsenen Spaß machen: leichter Hauptweg, fordernde Geheimwege.
- Zuerst ganz ohne Lernaufgaben.
- Bewegung nach der Probe auf dem Telefon (23.12.2026): **flott**, also Lauftempo 6,5, Schwerkraft 44, Absprung 17, Sprunghöhe 3,3 Kacheln.
- Die einfachen Formen aus P1 sind „hässlich und austauschbar“ und der Hintergrund wirkt starr (23.12.2026). Verlangt sind eine eigene Handschrift und sichtbarer Parallax.
- Items machen das Laufen dynamischer (23.12.2026): Nähkästchen, Nadelmagnet, Flitzeschuhe und Riesenknopf, dazu schickere Knöpfe und Hintergrundmusik beim Laufen. Vor P2 gebaut, siehe [P1b](phase-1b-items.md).

## Das Spiel

Romy läuft abends über die Dächer nach Hause. Die Stadt ist grau. Jeder Faden, den sie aufsammelt, gibt seiner Umgebung die Farbe zurück. Unterwegs sieht sie zwei Orte, an die sie nicht kommt. Im Atelier reicht das Garn, um **ein** kaputtes Ding zu flicken. Was sie wählt, öffnet einen anderen Weg.

| Abschnitt | Dauer | Was passiert |
|---|---|---|
| Dächer | 3 min | Laufen, springen, Fäden sammeln, Häuser werden bunt. Im Vorbeilaufen sichtbar: eine Turmluke zu weit oben, ein stockdunkler Hof |
| Atelier | 1 min | Wahl: Schirm oder Laterne. Das andere Stück bleibt sichtbar liegen |
| Turm oder Hof | 2–3 min | Ein paar Schritte zurück über das jetzt bunte Dach, der neue Weg ist offen |
| Atelier | 1 min | Das zweite Stück flicken, den Raum einrichten |
| Der andere Ort | 2–3 min | Hof oder Turm |
| Schluss | 30 s | Die ganze Altstadt leuchtet auf. Weit hinten bleibt ein Turm grau, davor steht ein Schatten mit einer langen Nadel |

### Regeln

- **Sofort spielen.** Kein Text und kein Menü vor dem ersten Schritt. Gesprochen wird während des Laufens, nie angehalten, höchstens eine Sprechblase zugleich.
- **Kein Verlieren.** Keine Leben, keine Zeit. Ein Sturz setzt nach 300 Millisekunden an den letzten Haltepunkt, Gesammeltes bleibt.
- **Farbe ist der Fortschritt.** Jeder Faden färbt vier Kacheln im Umkreis dauerhaft ein. Sind alle Fäden eines Hauses gesammelt, wird es ganz bunt, ein Fenster geht an und jemand winkt. Es gibt keinen Balken und keine Prozentzahl.
- **Kräfte ohne neue Knöpfe.** Schirm: Sprung in der Luft halten gleitet, im Aufwind trägt er nach oben. Laterne: leuchtet von selbst sechs Kacheln weit, nur in ihrem Licht werden Leuchtflächen fest.
- **Items wirken acht Sekunden.** Sie kommen aus Nähkästchen, brauchen keinen Knopf und sind nie nötig, um anzukommen. Schirm und Laterne bleiben dagegen für immer und öffnen Wege.
- **Es geht immer weiter.** Fehlt am Ende eines Abschnitts Garn für das nächste Stück, schenkt Zwirn den Rest. Kein Warten, kein Wiederholen als Pflicht.

### Garn und Knöpfe

| | Hauptweg der Dächer | Geheimwege ohne Kraft | Turm | Hof | Summe |
|---|---|---|---|---|---|
| Fäden | 45 | 15 | 25 | 25 | 110 |
| Knöpfe | 1 | 2 | 1 | 1 | 5 |

Die drei Fäden eines Nähkästchens zählen in diesen Summen mit. Ein Stück kostet 40 Fäden. Nach den Dächern sind höchstens 60 da, also reicht es sicher für eines und nie für beide. Nach dem zweiten Ort sind es mit mindestens 25 neuen oder dem Geschenk von Zwirn wieder 40. Knöpfe kaufen Einrichtung nach Geschmack: Zwirns Nest (1), Lichterkette (1), Plattenspieler (2, spielt im Atelier Musik). Alle drei zusammen kosten 4.

### Bildschirm

Maßstab ist das Telefon quer, Hochformat bleibt spielbar. Beim Laufen sieht man nur Fadenzahl oben links, Pause oben rechts und unten die Steuerung (links, rechts, springen), die Steuerung nur bei Berührung. Kein Kopfbereich, keine Hinweisknöpfe, keine Kästen.

### Gesprochene Zeilen

| Wann | Wer | Text |
|---|---|---|
| nach drei Sekunden Laufen | Romy | Nur noch übers Dach, dann bin ich zu Hause. |
| erster Faden | Zwirn | Da! Der Faden hat noch Farbe! |
| erstes Haus ganz bunt | Romy | Es wird wieder bunt! |
| unter der Turmluke | Zwirn | Da oben weht Wind. Fliegen müsste man können. |
| am dunklen Hof | Romy | Da unten sieht man ja gar nichts. |
| im Atelier vor der Wahl | Zwirn | Such dir eins aus. Ich halte den Faden. |
| Schirm geflickt | Romy | Er hält! Schief, aber er hält! |
| Laterne geflickt | Zwirn | Sie leuchtet. Und sie riecht nach Zitrone. |
| Schluss | Romy | Alles bunt. Fast alles. |

## Kontrakt

- **Zwei Orte im Code.** Bewegung und Level liegen unter `A/features/events/platformer/` und bleiben, wenn das Probestück trägt. Alles Übrige liegt unter `A/features/probe/` und lässt sich als ein Ordner löschen.
- **Zugang:** Route `/probe` hinter `authGuard`, nachgeladen, nirgends verlinkt.
- **Kein Backend-Code, kein Eventtyp, kein Schema, kein MCP-Vertrag.** Diese Anbindung an 13 Stellen lohnt erst, wenn das Spiel trägt.
- **Spielstand** nur im Browser (`localStorage`, Schlüssel `questoria.probe.v1`), mit „Von vorn“ im Pausenmenü. Bewusste Ausnahme von Critical Rule 4, weil nichts davon in echte Spielstände übergeht.
- **Bilder und Ton** kommen nie ins öffentliche Frontend (Critical Rule 6), sondern aus einer privaten Welt über die geschützte Auslieferung, siehe P4.
- **Auslieferung:** nur `deploy.cmd frontend`, je Phase mit eigener Freigabe. Diese Planfreigabe erlaubt weder Deploy noch das Anlegen der Bilderwelt.

## Finale Abnahmekriterien

- [ ] Von der Adresse bis zum ersten Schritt vergehen höchstens fünf Sekunden nach dem Laden, ohne Text und ohne Menü.
- [x] Beide Reihenfolgen (erst Schirm, erst Laterne) führen bis zum Schluss, auf dem Telefon quer und hoch und am Desktop mit Tastatur. (Nur lokal mit nachgebildeter Anmeldung und künstlicher Berührung.)
- [x] Nach der Wahl spielt sich der nächste Abschnitt mit einem Griff, den es vorher nicht gab.
- [ ] Nirgends steht der Spieler ohne nächsten Zug da, auch nicht mit der kleinstmöglichen Fadenzahl. (Nicht erfüllt: Sascha wusste nach dem Atelier nicht, wohin.)
- [x] Sascha hat das Probestück auf seinem Telefon gespielt und eine der drei Entscheidungen aus P5 getroffen.

## Unsicherste Stellen

- 🟡 **Spaß lässt sich nicht berechnen.** Deshalb endet P1 mit einer Probe von wenigen Minuten, noch ohne Bilder. Fühlt sich das Springen nicht gut an, wird dort nachgebessert und nichts darauf gebaut.
- **Farbmaske auf dem Telefon:** in P2 auf Saschas Telefon gemessen, höchstens 33 Millisekunden in den langsamsten 5 Prozent. Der Rückfall (Häuser wechseln als Ganzes) entfällt. P4 misst mit Bildern erneut.
- 🟡 **Laufbilder von Romy.** Passen sie nicht zusammen, wippt das Standbild.

## Von mir gesetzt

- Drei kleine Karten statt einer großen, verbunden durch Türen. Das lädt schneller und lässt sich einzeln ändern.
- Schnittlinge sind keine Gefahr: Springt Romy auf einen, faltet er sich zusammen und federt sie höher.
- Das Probestück gehört nicht zur Handlung von Kapitel 1, bis das entschieden ist.
- Zehn Minuten entstehen aus neuen Wegen, nicht aus Wiederholung.

## Danach

Trägt das Probestück, plant eine eigene Runde den Ausbau: Kräfte aus Gebäuden als Teil jeder Welt, Oberfläche in dieser Machart, Lernaufgaben in der Spielhandlung, neuer Zuschnitt von [Spielmodi](../../../planning/2026-12-22_neue-spielmodi/README.md) und [Nachtatelier](../../../planning/2026-12-22_nachtatelier-kapitel-1/README.md) (bisher „keine Basis, keine Rohstoffe“). Bis dahin bleiben beide Pläne unverändert geparkt.

## Summary

Romys Heimweg unter `/probe`: Dächer, Atelier mit Wahl zwischen Schirm und Laterne, Turm, Hof und Schluss, mit Bildern und Stimmen aus einer privaten Welt. Sascha hat bis ins Atelier gespielt und „ausbauen“ entschieden. Was weitergilt, steht im [Urteil](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026).

## Files touched

`frontend/src/app/features/probe/` (alles Übrige, als ein Ordner löschbar), `frontend/src/app/features/events/platformer/` (Bewegung), Route `/probe`, `tools/platformer/` (Nachrechnen der Level), ADR-047, private Welt „Probestück Altstadt“.

## Commits

`bc742cd`, `5f92c82` (P1), `62b5cb8` (P2), `6d2c0b7` (P3), `039768c` bis `659c6ce` (P4), `eb64a07` (P4b), `e5e6eea` (P5).

## Deviations from plan

- P1b (Items und Musik) kam vor P2 dazu.
- Die Dächer bestehen aus ganzen Häusern statt aus Spaltenstücken, die Turmluke hängt am Ballon.
- P5: eigener Durchlauf lokal statt auf questoria.info (kein Login). Der gerade Weg ist entschieden, aber nicht gebaut.

## Follow-ups

- Ateliertür direkt an den neuen Ort und zurück (Vorgabe für den Ausbau).
- Turm und Hof wiederholen sichtbar dieselben Häuser und Wände. Im Atelier sind Tisch und Tür gezeichnet, die Laterne ist viel größer als Romy.
- `atelier.scss` liegt über der Warnschwelle des Builds.
- Am Telefon nicht eigens geprüft: Plattenspieler, Tempo von Kamerablick und Farbwelle. Laut [P4-Report-Back](phase-4-ausstattung.md#report-back) waren sieben der neun Aufnahmen nicht angehört.
- Nach Änderungen an Turm oder Hof `tools/platformer/probe.cjs` laufen lassen.
