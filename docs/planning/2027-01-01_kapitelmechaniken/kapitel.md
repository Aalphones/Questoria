# Abdeckung der Kapitel

Stand laut Questoria `get_concept` am 02.01.2027. Maßgeblich sind die folgenden Fassungen einschließlich der Ergänzung zum vertikalen Klettern. Die Zuordnung beschreibt technische Anforderungen. Dramaturgie, Filmdaten und Musiktitel wurden nicht extern verifiziert.

| Konzept | Version | Kennung |
|---|---|---|
| Miraculous, Der Ursprung | 3 | `5ece74ff82639201b48ec36d9eda88a1` |
| Miraculous, Gesamtkonzept | 6 | `ac8f5db203412bb018bf636e956a78c3` |
| Disney, Rahmen | 4 | `75be0fdcf483d1023cd8b5f2ee5093a4` |
| Rapunzel | 3 | `382a1cb276be4e8ef945ba3792d055e1` |
| Vaiana | 10 | `c9340f42c6fead03e16e175cc0dbddd8` |
| Responsive Multiplan | 2 | `0bce8020e3d6d9de83169af9afe90c33` |

Alle Zeilen verwenden zusätzlich die Kapitelsteuerung, freiwilliges Wissen und die Musikregie sowie die Erzählbühne aus 0, 1, 6 und 8. „Bestand“ bedeutet, dass die Grundhandlung bereits einen Ereignistyp hat. Eingabe und Zusammenspiel sind noch abzunehmen. Präfixe M, R und V dienen nur der Dokumentation.

## M · Der Ursprung

Ergänzend Paket 3 für M02 getrennte Einführung nach Verwandlung, M03 optionaler Zugang, M04 Zug oder Druck, M05 vertikale Kombination, M06 Hindernisse, M07 optionaler Signalzugang, M08 freie Verfolgung mit 4, M09 Abdeckung, M12 Wippe und Platte mit 4, M13 markierte sichere Anker, M16 Rettungszugang und M18 unterscheidbare Illusionen. Wechsel nur am sicheren Punkt, keine Doppelsteuerung, keine Abhängigkeit von RPG-Werten. Nach der Turmprobe zuerst die Fälle 02, 04 und 05 neutral abbilden.

| Station | Mechanik | Phase |
|---|---|---|
| 01, 02 | Ziviler Einstieg, zwei Hilfsaktionen, Erkundung, Enthüllung, Bewegungsübung, danach beide Startfiguren | 1 |
| 03, 05 | Tutorial und späterer Boss, Objektwahl, zielgerichtete Zerstörung und separate Reinigung über `interaction_scene`, `puzzle` und `gesture`. Erste Auflösung ohne Reinigung | 1–3 |
| 04 | Rettung, Wegplanung und Dialog ohne Kampf | 1, 3 |
| 06, 07, 08 | Rettung, Schaltwege, Suche und Reihenfolge vor den Kämpfen | 2, 3, Bestand |
| 09, 10, 11 | Zeichnen und Licht, Hinweise und Entscheidung, Signalfolge mit taktischen Begegnungen | 2, 6, 7 |
| 12, 13, 14 | Logik, angekündigte zeitweise verdeckte Hindernisse mit sichtbarer Vorwarnung, Gesten, Bildvergleich und Paare, jeweils Kampf | 2–4, 6 |
| 15a, 15b | Zwei unabhängig überspringbare Kämpfe mit `cell_grid` oder `puzzle` und gesondertem `light_sequence`-Rhythmus | 1, 2, 8 |
| 16, 17, 18 | Abfolge und Rettung, Kombination und Hilfe, Illusionsvergleich vor dem Finale, Archivübergang | 1, 2, 6, 8 |

## R · Rapunzel

| Level | Mechanik | Phase |
|---|---|---|
| 01, 02, 03 | Kontur und Farbe als Bildebene, begehbares Atelier mit Rückkehr, Licht und Schatten | 3, 7, 8 |
| 04, 05, 06 | Verfolgung mit freier Route, Aufstieg ohne Seilfähigkeit, Objektzug, Abseilen und Schwung | 3, 4 |
| 07, 08, 09 | Ruhige Pendelkette oder Wippe, Suche mit Zoom und Aufmerksamkeit, Silhouetten und Zuordnung | 3, 4, 7, Bestand |
| 10, 11 | Gestaltung und Zuordnung mit freiwilligem Instrument, Fluchträtsel mit Druckplatte oder oberem Weg | 3, 4, 7, 8 |
| 12, 13 | Bewegte Anker, Bruch und vertikale Flucht, geskriptete Überflutung, Schwimmen, Licht, Holz und Ausgang | 3, 4, 8 |
| 14, 15, 16 | Interaktive Seildemo, Aussagen ordnen, beruhigen und begleiten | 3, 4, 8, Bestand |
| 17, 18 | Blumen und Flechtmuster, Straßenmalerei, Tanz, freiwillige Lichtaktion und eigenes Bild | 7, 8 |
| 19, 20 | Perspektiven ordnen, Ausschnitte untersuchen, Werk aus 02 mit festen Symbolen, Kontur und Erinnerungen | 6, 7, 8 |
| 21, 22 | Gefängnisrätsel mit Verfolgung, frei steuerbarer Ritt und erneuter Aufstieg | 3, 4 |
| 23, 24 | Freiwillige Aktion, Bild- und Lichtwechsel, Epilog, eigenes Bild und Erinnerungsstücke | 6–8 |

## V · Vaiana

| Level | Mechanik | Phase |
|---|---|---|
| 01, 02 | Erzählung mit freiwilliger Frage, scrollender Schutzabschnitt | 6, 8 |
| 03, 04 | Dorf und Ressourcen erkunden, optionale Trommeln | Bestand, 8 |
| 05, 06, 07 | Boot vorbereiten, geskriptete Rückkehr, Höhlensuche mit eingebettetem Wissen, ungestörter Abschied | 5, 6, 8 |
| 08, 09 | Boot zusammensetzen, Abfahrt und Sturm mit geskripteter Strandung | 5, Bestand |
| 10, 11, 12 | Detailbilder, Höhlenweg und Werkzeuginteraktion | Bestand |
| 13, 14, 15 | Verfolger auf See, Klettern und Rettung mit optionaler Weiterfahrt, Kurs planen und anwenden | 3, 5, 6 |
| 16, 17, 18 | Erkundung, Ablenkung, Plattformen, Zustandswechsel und Enthüllung | Bestand, 8 |
| 19, 20, 21, 22 | Ausweichen mit filmischem Rückschlag, ruhige Abschnitte, gleiche Bootsregeln mit echtem Durchbruch | 5, 8 |
| 23, 24 | Zielgerichtete Rückgabe, Heimkehr, Belohnung und freiwilliges Wissen | 6, 8 |

Generische Medienreferenzen und Kapitelstil bleiben Inhalt. Die Welt behält das Pflichtfeld `art_style`. Beim späteren Bau den jeweiligen Kapitelstilsatz zusätzlich in der Weltanleitung festhalten und bei Medienaufträgen für dieses Kapitel mitgeben. Pro Kapitel eine bebilderte Truhe einplanen, letzte Hauptmission als `boss` kennzeichnen. Dieses Kartensymbol erzwingt im Abenteuer keinen Kampf. Keine zusätzliche erfundene Handlung für das Öffnen einer Truhe.
