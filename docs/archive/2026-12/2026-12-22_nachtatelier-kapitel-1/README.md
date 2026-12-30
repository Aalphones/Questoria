# Nachtatelier, Kapitel 1: Der erste Stich

**Archiviert am 30.12.2026 auf Saschas Wunsch.** Das Kapitel ist privat auf questoria.info veröffentlicht; die Phasen 1–6 sind abgeschlossen. Phase 7 ist nur hinsichtlich Veröffentlichung abgeschlossen, nicht hinsichtlich Abnahme auf einem echten Gerät. Die offenen Prüfpunkte bleiben unten und im [Report-Back](phase-7-abnahme.md#report-back) erhalten. Sascha spielt selbst auf Prod.

Geschichte freigegeben am 22.12.2026, Zuschnitt als ganzes Spiel vom 24.12.2026. Start nach dem [Spielausbau](../2026-12-24_spielausbau/README.md) und der [Entwicklungssteuerung](../2026-12-25_entwicklungssteuerung/README.md), vor den [persönlichen Aufgaben](../../../planning/2026-12-22_persoenliche-aufgaben/README.md). Voraussetzung ist, dass Klettern, Kräfte, Stadt, Memory, Lichterfolge und Klang auf questoria.info laufen.

Ziel: Das erste Kapitel einer eigenen Superheldenwelt, vollständig bebildert, vertont, mit Musik und auf questoria.info spielbar. Fünf Missionen der Geschichte und drei freie Gassen, dazu Atelier und Stadt, zusammen rund eine Stunde. Die gemeinsamen Programmfunktionen für Belohnungen entstehen vorab im Spielausbau, Phase 15a. Die Welt selbst entsteht über MCP.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Figuren und Bildstil](phase-1-figuren.md) | standard | complete |
| 2 | [Romy in Bewegung](phase-2-romy-bewegung.md) | heikel | complete |
| 3 | [Welt, Kapitel und Bilder](phase-3-welt.md) | standard | complete |
| 4 | [Belmira bauen](phase-4-stadt.md) | heikel | complete |
| 5 | [Missionen, Aufgaben und Level](phase-5-missionen.md) | heikel | complete |
| 6 | [Stimmen, Musik und Geräusche](phase-6-klang.md) | standard | complete |
| 7 | [Abnahme und Veröffentlichung](phase-7-abnahme.md) | standard | veröffentlicht; offene Abnahme (Follow-ups) |

Jede Phase liest diese Datei, die eigene Phase, [Figuren](figuren.md), [Drehbuch](drehbuch.md), ab Phase 2 [Feiern und Easter Eggs](feiern.md), und offene [Befunde](FINDINGS.md). T steht für `data/_authoring/`. Was am Probestück gefiel und was nicht, steht im [Urteil](../2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026).

## Die Geschichte

Belmira ist eine Großstadt von heute, mit Smartphones, E-Rollern und Leuchtreklame zwischen den Altbauten. Dort tragen reparierte Dinge eine Kraft: Wo etwas zerbrach und mit Liebe geflickt wurde, leuchtet die Nahtstelle. Vier Jugendliche entdecken das, als jemand beginnt, der Stadt die Farben zu stehlen. Wer seine Farbe verliert, verliert auch den Mut.

Der Dieb ist Romys Opa August, der Einzige, der immer an sie geglaubt hat. Er sammelt Farben, um seinen Zwillingsbruder Linus aus der Welt hinter einem zerbrochenen Spiegel zu holen. Der Spiegel wirft jede einzelne Kraft zurück, zwei zugleich nicht. Deshalb gewinnen die vier nur gemeinsam.

**Thema:** Was einmal kaputt war, ist nicht wertlos. Das gilt für Dinge, für Romys Selbstzweifel und für Opa.

| Kapitel | Inhalt |
|---|---|
| 1 Der erste Stich | Die vier finden zusammen, die erste graue Straße wird wieder bunt, Romy schreibt den ersten Brief. Nur der Spieler sieht am Ende die graue Nadel in Opas Werkstatt |
| 2 Im Futter | Die Briefe zwischen Romy und Elian werden ehrlicher, die Farben weniger. Jaro erkennt Romys Schrift |
| 3 Falscher Verdacht | Das Team beschuldigt Jaro. Tilda und Romy streiten zum ersten Mal richtig |
| 4 Aufgetrennt | Romy entdeckt Opas Geheimnis, Elian erfährt, wer ihm schreibt. Beides geht zuerst schief |
| 5 Das unfertige Kleid | Die ganze Stadt wird zum Webstuhl. Romys schiefste Naht hält den Spiegel offen, Linus kehrt zurück, und sie liest Elian den letzten Brief selbst vor |

Dieser Plan baut nur Kapitel 1. Die übrigen stehen als Handlungsbögen im Weltkanon.

## Kontrakt

- Welt „Nachtatelier“, zuerst privat. Ein Kapitel „Der erste Stich“ (ein Gebiet, Ort Altstadt), eine Basis „Belmira“ mit Atelier. Betreten wird sie über Galaxie, Kapitelauswahl und Kapitelpfad ([ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)): fünf Hauptmissionen in Knotenreihenfolge, „Vier gegen Grau“ als `boss`, die drei Gassen als freiwillige Abzweige (`optional: true`) und eine Truhe (`kind: reward`).
- Lernstufen: `lehrling` (Klasse 1, Vorlesen empfohlen) und `meister` (Klasse 2). Jede Aufgabe belegt beide. Die Level sind in beiden Stufen gleich, nur die Aufgaben dazwischen unterscheiden sich. Fragentore gibt es nicht.
- Rohstoffe `garn` (häufig, zum Bauen und Flicken), `knopf` (selten, für Ideen) und `zahnrad` (Fundstück aus Messing, für Ruinen).
- Kräfte: der geflickte Regenschirm (`glide`) und die geflickte Laterne (`light`).
- Alle Aufgaben sind ausgelagert und tragen mindestens vier feste Fassungen je Stufe, das Sortieren zieht seine Gegenstände aus einem Vorrat, damit [persönliche Aufgaben](../../../planning/2026-12-22_persoenliche-aufgaben/README.md) sie später ersetzen können. Datenpools gibt es in dieser Welt nicht.
- Dialogzeilen höchstens 110 Zeichen, mit `text_simple`, wenn die Zeile länger als 60 ist. Je Dialogblock höchstens zehn Zeilen.
- Fünf Sammelkarten, je Mission der Geschichte eine: Romy und Zwirn, Tilda und Schaum, Elian und Tock, Jaro und Knurps, das Team.

### Belohnungen und versteckte Szenen

**Ab der ersten Vorschau verbindlich.** Der [Fortschrittsbalken](../../../../data/_authoring/README.md#sterne-fortschritt-und-sammelziele) wirkt wie eine Naht, die mit jedem erledigten Schritt länger wird. Vom Dialog bis zur Vergabe sind Zähler, Sternplätze für die bisherige Bestleistung und das Sammelziel sichtbar und auf Wunsch hörbar. Auf dem Kapitelpfad fünf Hauptmissionen mit bis zu 15 Sternen und drei freiwillige Gassen mit bis zu neun Sternen getrennt zeigen. Alle 24 Sterne sind in jeder Lernstufe erreichbar. Bei Stufenwechsel keine doppelte Vergabe. Keine Mindeststernzahl, Abzweigung oder Entdeckung sperrt die Geschichte.

| Abschluss | Erstgewinn | Reaktion nach dem Speichern |
|---|---|---|
| Der gesprungene Fingerhut | Karte „Romy und Zwirn“ | Romy tanzt auf den Zehenspitzen. Zwirn wickelt sich um ihre Schuhe. Beide hüpfen im Gleichschritt weiter. |
| Waschgang Grau | Karte „Tilda und Schaum“ | Romy und Tilda wirbeln wie eine Waschtrommel. Schaum bläst ihnen Seifenblasenkrönchen auf. |
| Takt im Dunkeln | Karte „Elian und Tock“ | Romy klatscht, Elian tanzt. Tock dirigiert mit den Ohren. |
| Rückenwind | Karte „Jaro und Knurps“ | Jaro verbeugt sich. Romy dreht sich am Schirm, Knurps schläft unbeeindruckt weiter. |
| Vier gegen Grau | Teamkarte und Kapitelmedaille „Goldener Fingerhut“ | Die vier formen eine leuchtende Naht. Nach dem stillen letzten Bild bei Opa bleibt die Ergebnisfeier leise. |
| Gasse der Bäcker | Medaille „Goldene Brezel“ | Romy tanzt mit Zwirn, der sich zur Brezel biegt. |
| Kanalufer | Medaille „Schirmkapitänin“ | Romy dreht den Schirm um. Zwirn steigt ein und rudert mit dem Schwanz. |
| Uhrturm | Medaille „Pünktlich genug“ | Romy macht den letzten Tanzschritt, Tock schiebt den Minutenzeiger passend zurück. |

Die fünf Hauptmissionen verwenden die normale Erstversuchswertung. In jeder Gasse gibt das Erreichen des Ziels einen Stern, jeder der beiden verschiedenen gefundenen Knöpfe einen weiteren, auch verteilt über mehrere erfolgreiche Läufe. Zahnräder, gekaufte oder hergestellte Knöpfe und wiederholtes Einsammeln derselben Position zählen nicht. Tore dürfen falsch beantwortet werden. Jeder Erstgewinn ist mit Hilfe erreichbar. Der Hauptweg bleibt unverändert. Alle fünf zusätzlichen Erfolge erhalten eigene Symbole und hörbare Hinweise (Phase 3).

**Figurenjubel.** Bei neuer Bestleistung dreht Romy den Fingerhut wie einen Kreisel. Bei einfacher Wiederholung gibt es einen kurzen Gruß. Den ersten Abschluss mit allen gleichzeitig gewonnenen Stücken nur einmal feiern. Die Feier ist sofort überspringbar. Der Nachspann bleibt ungestört. Bei reduzierter Bewegung steht das ruhige Schlussbild bereit.

### 🥚 Easter Eggs (Spoiler für Autoren)

Nach dem jeweiligen Abschluss erscheint am Kapitelpfad als Abzweig beim Knoten der Mission ein kleines, separat bedienbares Detail. Die Pointe funktioniert ohne Ton und ohne Lesen. Erneutes Antippen spielt sie wieder ab. Kein Fund verändert den Spielstand. Weder der Name des Auslösers noch der Hinweis verrät die Pointe.

| Nach Mission | Auslöser | Szene |
|---|---|---|
| 1 | Lose Garnschlaufe am Werkstattfenster | Zwirn zieht am Faden. Sein eigener Bauch wird immer kleiner. Er stoppt, schaut auf den Faden und strickt sich einen viel zu großen Pullover. |
| 2 | Eine einsame Socke am Waschsalon | Schaum schüttelt energisch den Kopf. Eine Seifenblase steigt auf. Darin schwimmt die zweite Socke. Er setzt sich auf die Blase. |
| 3 | Ein Taktstock am Bühnenvorhang | Tock hebt den Taktstock. Alle Fenster gehen gleichzeitig an. Eines kommt zu spät. Tock läuft hin und stellt es eine Sekunde vor. |
| 4 | Ein winziger Leitkegel auf dem Dach | Knurps hebt den Kegel wie eine Schlafmütze. Darunter liegt ein noch kleinerer Kegel. Er setzt beide auf und schläft weiter. |

### Der gerade Weg

Jeder Schritt führt über den Hauptknopf zum nächsten. Freie Gassen, freies Bauen und Ruinen sind immer Zugabe.

| Schritt | Was passiert | Öffnet |
|---|---|---|
| 1 | Mission „Der gesprungene Fingerhut“: Klettern durch die Regale der Werkstatt, `sorting` Stoffe, `memory` Bild und Wort | Atelier |
| 2 | Atelier: Regenschirm flicken | Mission 2 |
| 3 | Mission „Waschgang Grau“: `multiple_choice` Mengen vergleichen, Klettern über die Wäscheleinen mit Schirm (zwei Abschnitte, dazwischen `multiple_choice`), `text_input` Socken | Stadt, erstes Viertel, Gasse der Bäcker |
| 4 | Stadt: erstes Haus bauen | Mission 3, Idee Waschsalon |
| 5 | Atelier: Laterne flicken | Mission 3 |
| 6 | Mission „Takt im Dunkeln“: `light_sequence` merken, Klettern hinter der dunklen Bühne mit Laterne, `light_sequence` fortsetzen, `multiple_choice` Reime | Theaterviertel mit der Ruine des Theaters, Gasse Kanalufer |
| 7 | Stadt: Haus auf Stufe 2 ausbauen | Mission 4 |
| 8 | Mission „Rückenwind“: Lieferadresse wählen, dann die Dächer mit Schirm und Laterne in drei Abschnitten, dazwischen `text_input` und `multiple_choice` | Gasse Uhrturm |
| 9 | Mission „Vier gegen Grau“: `memory` Zahl und Menge, `number_line`, `light_sequence` merken, Klettern durch die Fadengasse, die dabei bunt wird | Kanalviertel mit der Ruine der Mühle, Nachspann |

Freie Gassen, jede ein Klettern mit zwei Knöpfen und drei Zahnrädern: Gasse der Bäcker, Kanalufer, Uhrturm.

| Mission | Lernziele |
|---|---|
| 1 | `he_gs1_su_materialien`, `he_gs1_deu_einfache_woerter_lesen` |
| 2 | `he_gs1_mat_mengen_vergleichen`, `he_gs1_mat_addition_bis_10` |
| 3 | `he_gs1_mat_muster_geometrisch`, `he_gs1_deu_reime_erkennen` |
| 4 | `he_gs1_mat_nachbarzahlen`, `he_gs1_deu_buchstabe_im_wort` |
| 5 | `he_gs1_mat_zahlenstrahl`, `he_gs1_mat_mengen_erkennen` |

## Finale Abnahmekriterien

- [ ] Alle acht Orte sind mit einem, zwei oder drei Sternen abschließbar. Im frischen Spielstand sind 24 Sterne, fünf Karten, vier Medaillen und fünf Erfolge tatsächlich erreichbar. Bestleistung, Vergabe und Fundorte stimmen nach Fortsetzen und Wiederholen.
- [ ] Der erste Vorschauabschnitt zeigt die Fortschrittsnaht, Figurenjubel und zwei Entdeckungen. Für das ganze Kapitel sind alle acht Feiern und vier Easter Eggs mit den fertigen Medien belegt, ohne Zwang zum Warten oder wiederholte Vergabe.

- [ ] Alle fünf Missionen und die drei Gassen spielen auf questoria.info von vorn bis hinten, in beiden Lernstufen, auf Telefon quer, Tablet und Desktop.
- [ ] Vom ersten Bild bis zum Nachspann führt immer der Hauptknopf weiter. Niemand muss Garn nachholen, um die Geschichte fortzusetzen.
- [ ] Schirm und Laterne sind nach dem Flicken im direkt folgenden Level nötig und sofort zu benutzen.
- [ ] Belmira sieht nach Kapitel 1 sichtbar anders aus als am Anfang. Mindestens zwölf verschiedene Gebäude lassen sich bauen, davon acht in drei Stufen. Drei Ruinen lassen sich aufbauen.
- [ ] Jede Figur ist auf allen Bildern als dieselbe zu erkennen und an der Silhouette von den anderen zu unterscheiden.
- [ ] Jede Dialogzeile, Ansage und feste Frage hat eine angehörte Aufnahme.
- [ ] Der Spieler versteht ohne Erklärung, warum zwei Kräfte zusammen nötig sind, und sieht am Ende die graue Nadel.
- [ ] Figuren, Namen, Kleidung, Gegenstände, Begleiter und Bilder sind eigene Entwürfe.
- [ ] Die Vollprüfung meldet keinen Blocker, jede Warnung ist begründet.

## Unsicherste Stellen

- **Romys Lauf** ist entschieden (Sascha, 28.12.2026): Blender-Figur mit langem Schritt, kein Standbild. Offen ist nur der Blick auf einem echten Gerät.
- 🟡 **Zieht die Welt beim Kind?** Das zeigt nur das Spielen. Das ganze Kapitel ist seit dem 28.12.2026 auf questoria.info, Sascha spielt es dort.
- 🟡 **Preise der Stadt.** Der Pflichtweg ist nachgerechnet, der Spaß am freien Bauen nicht. Phase 7 spielt die Welt einmal mit einem frischen Spielstand und stellt nach.
- **Namen** sind per Websuche geprüft. „Tock“ heißt auch eine Figur in „The Phantom Tollbooth“ und bleibt trotzdem (Sascha, 28.12.2026).

## Von mir gesetzt

- Die Geschichte bleibt, wie sie freigegeben ist. Neu sind Kletterlevel in jeder Mission und kurze Zeilen für Atelier und Stadt.
- Sortieren, Memory, Lichterfolge und Quiz bleiben, aber nie steht eines allein als ganze Mission.
- Laterne und Schirm sind Fundstücke, keine Herzstücke. Die Herzstücke der vier bleiben ihre eigenen Kräfte in der Geschichte.
- Fassaden, Atelierraum, Schirm, Laterne und Kacheln des Probestücks werden weiterverwendet.
- Romys Zweifel sind sichtbar, werden aber nie verspottet. Lachen darf man über Missgeschicke, nicht über sie.
- Die Romanze bleibt bei Herzklopfen, Briefen und Verlegenheit.
- Opa wirkt in Kapitel 1 durchgehend liebevoll. Die Nadel am Ende ist der einzige Hinweis.

## Summary

Kapitel 1 ist seit 28.12.2026 privat veröffentlicht. Phase 6 ergänzte die Vertonung am 29.12.2026; das Nachfolger-Release mit gemeinsamer Stadt ist aktiv. Die technische Vollprüfung des Vertonungs-Releases war ohne Blocker und Warnungen. Das ist keine Abnahme am Gerät.

## Files touched

Weltinhalte und Medien auf questoria.info, lokale Medien unter `data/themes/nachtatelier/`; Archivierung mit unveränderten historischen Quellen und aktualisierten Dokumentationslinks.

## Commits

Historische Umsetzungsbelege in den Report-Backs der sechs abgeschlossenen Phasen. Der Commit dieser Archivierung enthält nur Dokumentation.

## Deviations from plan

- Sascha übernahm die Vertonung ausdrücklich ungehört; die offenen Hörprüfungen bleiben dokumentiert.
- Der alte Vorschau-/Abnahmeplan wird nicht als zusätzlicher Entwicklungsauftrag zum Durchspielen durch Agenten übernommen; Sascha prüft selbst auf der veröffentlichten Version.
- Die Stadt wurde inzwischen nach dem [Konzept der gemeinsamen Stadt](../2026-12-28_gemeinsame-stadt/README.md) weiterentwickelt.

## Follow-ups

- **Prod-Abnahme durch Sascha:** [Phase 7](phase-7-abnahme.md) und die [finalen Kriterien](#finale-abnahmekriterien), insbesondere Steuerung am Telefon/Tablet/Desktop, beide Lernstufen, Sternwerte, Sammlung, Feiern, Easter Eggs, Spielstand nach erneutem Laden, Rückweg auf ein früheres Release; Dauer und Preise, Pflichtweg und freies Bauen.
- **Darstellung:** Figurenmaßstab und Lauf, Bildreihe aller Figuren/Gebäude/Hintergründe, Überdeckung des Aufdeckbilds durch den Vorlesen-Knopf in Mission 5 quer, Lage der vier Entdeckungen, Fingersteuerung und „Hilf mir rüber“ am echten Gerät. Keine Abnahme behauptet.
- **Audioqualität und fehlende Aufnahmefelder:** 18 schwache Sprachaufnahmen nach drei Nachversuchen; Namen, Aussprache, Musiknaht und Lautstärke prüfen. Sternbedingungen, Sammelziele, Fundorte, Gewinne, Ruinentexte und Baupläne haben kein eigenes Aufnahmefeld; bei Zeilen mit einfacher Fassung spielt der Vorlese-Knopf auch im Lesemodus diese Fassung. Details in [Phase 6](phase-6-klang.md#report-back).
- **Toolkit:** Muss klar dokumentieren, dass Schirm und Laterne für die Levelprüfung als `item_owned` an der Mission selbst oder am Gebiet stehen müssen; eine Vorgängermission genügt nicht. In `reveal` schließen sich `items` und `layers` aus ([FINDINGS](FINDINGS.md)).
- **Weitere Entscheidungen:** Ob „Probestück Altstadt“ zurückgezogen wird, ist weiterhin offen. Kapitel 2 nach Rückmeldungen von Sascha planen. Keine Spiele oder Medien wurden durch die Archivierung entfernt.
