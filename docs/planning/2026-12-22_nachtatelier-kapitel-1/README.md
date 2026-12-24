# Nachtatelier, Kapitel 1: Der erste Stich

Stand 22.12.2026, Geschichte freigegeben. Start nach Abschluss der [neuen Spielmodi](../2026-12-22_neue-spielmodi/README.md) und vor den [persönlichen Aufgaben](../2026-12-22_persoenliche-aufgaben/README.md). Voraussetzung sind `memory`, `light_sequence` und `platformer` auf questoria.info.

Vor Beginn mit dem [Urteil über das Probestück](../2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026) abgleichen.

Ziel: Das erste Kapitel einer eigenen Superheldenwelt, vollständig bebildert, vertont und auf questoria.info spielbar. Fünf Missionen, zusammen 30 bis 40 Minuten. Alles entsteht über MCP, ohne Änderung am Programm.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Figuren und Bildstil](phase-1-figuren.md) | heikel | pending |
| 2 | [Welt, Karten und Orte](phase-2-welt.md) | standard | pending |
| 3 | [Missionen, Aufgaben und Level](phase-3-missionen.md) | heikel | pending |
| 4 | [Stimmen](phase-4-stimmen.md) | standard | pending |
| 5 | [Abnahme und Veröffentlichung](phase-5-abnahme.md) | standard | pending |

Jede Phase liest diese Datei, die eigene Phase, [Figuren](figuren.md), [Drehbuch](drehbuch.md) und offene [Befunde](FINDINGS.md). T steht für `data/_authoring/`.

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

- Welt „Nachtatelier“, zuerst privat. Ein Gebiet „Altstadt“ mit fünf Orten in fester Reihenfolge, keine Basis, keine Rohstoffe.
- Lernstufen: `lehrling` (Klasse 1, Vorlesen empfohlen) und `meister` (Klasse 2). Jede Aufgabe belegt beide.
- Paare und Sortiergegenstände kommen aus Datenpools, damit [persönliche Aufgaben](../2026-12-22_persoenliche-aufgaben/README.md) sie später ersetzen können. Die Fragen dazu sind fest und haben eine Aufnahme. Alle übrigen Aufgaben sind ausgelagert mit `pool` aus mindestens vier festen Fassungen je Stufe.
- Dialogzeilen höchstens 110 Zeichen, mit `text_simple`, wenn die Zeile länger als 60 ist. Je Dialogblock höchstens zehn Zeilen.
- Fünf Sammelkarten, je Mission eine: Romy und Zwirn, Tilda und Schaum, Elian und Tock, Jaro und Knurps, das Team.

| Mission | Ort | Spiel und Aufgaben | Lernziele |
|---|---|---|---|
| 1 Der gesprungene Fingerhut | Opas Werkstatt | `sorting` Stoffe nach Eigenschaft, `memory` Bild und Wort | `he_gs1_su_materialien`, `he_gs1_deu_einfache_woerter_lesen` |
| 2 Waschgang Grau | Tildas Waschsalon | `multiple_choice` Mengen vergleichen, `text_input` Socken zusammenzählen | `he_gs1_mat_mengen_vergleichen`, `he_gs1_mat_addition_bis_10` |
| 3 Takt im Dunkeln | Altes Theater | `light_sequence` merken, danach Muster fortsetzen, `multiple_choice` Reime | `he_gs1_mat_muster_geometrisch`, `he_gs1_deu_reime_erkennen` |
| 4 Rückenwind | Dächer der Altstadt | `platformer` mit drei Toren | `he_gs1_mat_nachbarzahlen`, `he_gs1_deu_buchstabe_im_wort` |
| 5 Vier gegen Grau | Fadengasse | `memory` Zahl und Menge, `number_line`, `light_sequence` merken | `he_gs1_mat_zahlenstrahl`, `he_gs1_mat_mengen_erkennen` |

## Finale Abnahmekriterien

- [ ] Alle fünf Missionen spielen auf questoria.info von vorn bis hinten, in beiden Lernstufen, auf Tablet und Desktop.
- [ ] Jede Figur ist auf allen Bildern als dieselbe zu erkennen und an der Silhouette von den anderen zu unterscheiden.
- [ ] Jede Dialogzeile, Ansage und feste Frage hat eine angehörte Aufnahme.
- [ ] Der Spieler versteht ohne Erklärung, warum zwei Kräfte zusammen nötig sind, und sieht am Ende die graue Nadel.
- [ ] Figuren, Namen, Kleidung, Gegenstände, Begleiter und Bilder sind eigene Entwürfe.
- [ ] Die Vollprüfung meldet keinen Blocker, jede Warnung ist begründet.

## Unsicherste Stellen

- 🟡 **Gleichbleibende Figuren über viele Bilder.** Neun Figuren mit mehreren Gefühlen sind der größte Brocken. Phase 1 beginnt mit Romy allein und geht erst nach Saschas Zustimmung weiter.
- 🟡 **Zieht die Welt beim Kind?** Das zeigt nur das Spielen. Phase 3 gibt deshalb Mission 1 als Vorschau frei, bevor alle Stimmen entstehen.
- 🟡 **Namen.** Ob „Nachtatelier“ oder „Flicklinge“ anderswo schon verwendet wird, ist nicht recherchiert. Phase 1 prüft das per Websuche, bevor Bilder entstehen.

## Von mir gesetzt

- Eine Stadt, eine Karte, fünf Orte. Weitere Gebiete kommen mit den nächsten Kapiteln.
- Romys Zweifel sind sichtbar, werden aber nie verspottet. Lachen darf man über Missgeschicke, nicht über sie.
- Die Romanze bleibt bei Herzklopfen, Briefen und Verlegenheit.
- Opa wirkt in Kapitel 1 durchgehend liebevoll. Die Nadel am Ende ist der einzige Hinweis.

## Summary

## Files touched

## Commits

## Deviations from plan

## Follow-ups
