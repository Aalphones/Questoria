# Kartenduelle: Spielfluss und Referenzen

## Recherche (offizielle Quellen)

- [CD Projekt Red – A Beginner's Guide to GWENT](https://www.playgwent.com/en/news/19701/a-beginners-guide-to-gwent): knapper gemeinsamer Handvorrat über mehrere Runden, passender Zeitpunkt zum Passen und taktische Reihenwahl erzeugen Abwägungen. Die Questoria-Reihenmehrheit bleibt ein eigenes Regelwerk.
- [Mattel – UNO Rules: Official Rules vs House Rules](https://shop.mattel.com/pages/uno-rules-house-rules) und [offizielle Anleitung](https://service.mattel.com/instruction_sheets/HJH90-Eng.pdf): gemeinsame offene Ablage, Übereinstimmung von Merkmalen, Ziehen und die Möglichkeit, die gerade gezogene Karte zu spielen; Spezialkarten unterbrechen den normalen Zugablauf. Die Questoria-Variante verwendet eigenständige Siegel und Kartenwerte, keine Originalkarten oder Regeltexte.
- [Blizzard – Hearthside Chat: Tips for Hearthstone](https://hearthstone.blizzard.com/en-us/news/14397231): Energie-Kurve, gezielte Kartentauschgeschäfte auf dem Spielfeld und vorausschauende Positionierung geben dem Ausdauer-Duell Entscheidungen über mehrere Züge.
- [Ravensburger – Learning Disney Lorcana TCG: Important Beginners Tips](https://disneylorcana.com/en/news/2026/08/beginners-tips/) und [Ways to play](https://disneylorcana.com/en/play/ways-to-play/): alternative Siegpunkte, Kosten, Rollen von Figuren, Kartenziehen vor weiteren Entscheidungen und das Abwägen von Angriff gegen Fortschritt.
- [Pokémon – TCG Glossary](https://www.pokemon.com/us/play-pokemon/about/pokemon-tcg-glossary/): aktive Kämpfer, an Karten gebundene Energie und Preisgewinn sind weitergehende Mechanik; keine Nachbildung dieser besonderen Zonen und Regeln in diesem Paket.

## Implementierte Regeln

Ein generischer deterministischer Kartenkern, drei konkrete Profile:

- **Reihen:** optionale `row_play_limit` beendet nach einer konfigurierbaren Anzahl gespielter Karten automatisch den Zug; `round_draw` gibt am Rundenbeginn Karten nach. Bestehende Regeln ohne diese Optionen (Mehrheit der Reihen, Zug-Aktionen, Passen und Kartenübernahme) behalten ihre bisherigen Ergebnisse.
- **Ausdauer:** optional `charge_from_hand` – je Zug eine Karte gegen einen bleibenden Energiepunkt (kein Echtgeld); optionaler Sternpunkte-Wettlauf (`quest_goal` und Karten-`quest_points`): dieselbe Einheit kann entweder angreifen oder Punkte sammeln; beides erschöpft sie für den laufenden Zug.
- **Matching/Siegelfest:** beide Decks bilden einen gemeinsamen gemischten Vorrat. `rows` definieren hier die benannten Siegel. Nicht-Joker haben `seal` und `rank`; Karten dürfen bei passendem Siegel oder Zahl abgelegt werden. Eine gezogene Karte kann sofort ausgespielt werden, andere Handkarten danach nicht. Actions: `skip`, `draw_two`, `wild`; eine freie Siegelwahl. Bei Bedarf wird die Ablage bis auf die oberste Karte wieder gemischt. Wer zuerst keine Handkarten mehr hat, gewinnt. Bei authored Zuglimit gewinnt die kleinere Hand; gleiche Hände ergeben Unentschieden. Keine kumulierten Penalties, 12 Handkarten maximal, gemeinsame Menge beider Decks maximal 48, 256 Aktionen im allgemeinen Kernel. Der Bot nutzt dieselbe legale Auswahl.

Die neuen Felder sind in Schema 2 geprüft. Bestehende Replays für `rows` und `endurance` laufen weiter, neue Züge sind in Browser- und Server-Lesern registriert. Die Regeln entscheiden nie aufgrund einer Animation. Ein gespeicherter Zug enthält nur die Aktion, nicht frei wählbare Belohnungsbeträge.

## Spielfluss

Gemeinsame Arena statt rein tabellarischer Kartenliste: verdeckte gegnerische Karten, Hand, leuchtende legale Platzierungsfelder, markierte Ziele, eigener/gegnerischer Zug, Kartenwerte und tatsächliche Stapel. Direktes Antippen der Karte und Reihe, Drag-and-drop mit ausdrücklicher legaler Platzierung sowie dieselben Schaltflächen für Tastatur bzw. Controller. Kartenaktionen erzeugen sequenzielle tatsächliche Zwischenzustände aus dem Replay; Bot-Züge, Ziehen, Angriffe, Schaden und Rundenwechsel werden mit Anzeigen und kurzen Animationen nachvollziehbar. Reduzierte Bewegung wird berücksichtigt. Ergebnis und Zahlung des Einzelspiels bleiben autoritativ im Match-Reducer; die Zusammenfassung erscheint nach der Darstellung, keine Belohnung durch einen UI-Zustand.

## Lab und Grenzen

Die Autorenbeispiele `kurze_reihen`, `sternpfad` und `siegelfest` demonstrieren knapp gehaltene Formate. Für das Mechanik-Labor bestehende Missions-IDs behalten und nur Werte ändern: Reihen ein Sieg, sechs Züge, drei Startkarten, ein Ausspiel pro Zug; Ausdauer acht Züge, acht Ausdauer, Sternziel drei. Beide Testlevel können gezielt `allow_loss:true` setzen, um die Mechanik nach einem einzigen Ergebnis zu beenden.

Nicht implementiert: vollständige spezielle Regeln von Pokémon, Yu-Gi-Oh, Lorcana oder anderen kommerziellen Kopien, zusätzliche freie Zonen, komplexe Reaktionsketten, lokaler/Online-Mehrspieler. Kein Kartenbild oder Kartentext dieser Marken übernommen. Die virtuellen Karten bleiben Konfigurations- bzw. eigene Medienobjekte. Gameplay-Dauer/Eignung werden nicht durch echte Spieltests behauptet.
