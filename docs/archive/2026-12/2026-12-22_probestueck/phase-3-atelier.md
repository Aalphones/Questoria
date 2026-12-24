# P3 · Das Atelier und die Wahl

## Kontext

[Regeln und Kontrakt](README.md) mit Preisen und Zeilen · Ergebnis von [P2](phase-2-daecher.md) · `A/features/probe/`, `docs/conventions/{angular,css}.md`. Ein Entwurf existiert nicht, der Aufbau unten gilt.

## Aufbau

- Das Atelier ist ein Raum über den ganzen Bildschirm, kein Menü. Romy steht darin, Zwirn sitzt auf dem Tisch. Links hängt der kaputte Schirm, rechts steht die kaputte Laterne, in der Mitte der Nähtisch, hinten das Fenster mit Blick auf die Dächer. Das Fenster zeigt, welche Häuser schon bunt sind.
- Antippen eines Gegenstands: Er kommt groß nach vorn, darunter eine kurze Bewegungsszene von drei Sekunden (Romy gleitet, Romy leuchtet), eine Zeile Text („Trägt dich durch die Luft“, „Zeigt, was im Dunkeln liegt“) und **ein** Knopf „Flicken“ mit dem Preis in Garnrollen. Danebentippen legt ihn zurück.
- Drei freie Plätze für Zwirns Nest, Lichterkette und Plattenspieler sind als gestrichelter Umriss zu sehen, der Preis in Knöpfen steht daran.
- Die Tür rechts führt hinaus. Solange ein Stück bezahlbar und keines geflickt ist, wartet Zwirn davor und zeigt auf den Tisch.

## Umsetzung

- [x] `A/features/probe/atelier/` als Angular-Komponente mit echten Knöpfen über dem Bild, damit Tastatur und Vorlesen funktionieren. Fokus wandert beim Öffnen auf „Flicken“ und danach zurück.
- [x] `A/features/probe/probe-state.ts`: ein Zustand mit Fäden, gesammelten IDs, Knöpfen, geflickten Stücken, Einrichtung, Abschnitt und Haltepunkt, dazu reine Funktionen `collect`, `repair`, `furnish`, `topUp`. Gespeichert wird bei Haltepunkt, Tür und Kauf. Unlesbarer Stand beginnt von vorn. (Anders geschnitten, siehe Report-Back.)
- [x] `topUp`: Beim Betreten des Ateliers füllt Zwirn auf 40 Fäden auf, wenn noch ein Stück offen ist. Sichtbar als Geschenk, nicht als Fehlbetrag.
- [x] Flicken als kleine Handlung: Finger oder Taste gedrückt halten, der Faden näht in 1,5 Sekunden entlang der Bruchstelle, die Naht leuchtet auf, das Stück springt Romy in die Hand. Loslassen hält nur an.
- [x] Nach dem Flicken verändert sich der Raum dauerhaft: Das Stück hängt leuchtend an der Wand, ein Fenster mehr brennt, das Dach des Ateliers ist von außen größer.
- [x] Erstes Hinausgehen mit einer neuen Kraft: Die Kamera schwenkt eine Sekunde auf den passenden Ort. Kein Text.
- [x] Schluss, sobald beide Orte fertig sind und Romy das Atelier verlässt: Farbwelle über die ganze Altstadt, Fenster gehen reihum an, dann der graue Turm mit dem Schatten. Danach „Weiter spielen“ und „Von vorn“.

## Abnahmekriterien

- [x] Beide Reihenfolgen laufen bis zum Schluss durch, auch mit null freiwillig gesammelten Fäden.
- [x] Zu keinem Zeitpunkt sind beide Stücke zugleich bezahlbar, bevor eines geflickt ist.
- [x] Neuladen im Atelier, mitten im Flicken und nach dem Schluss verliert und verdoppelt nichts.
- [x] Im Atelier stehen nie mehr als ein Textblock und ein beschrifteter Knopf zugleich.
- [x] Alles ist mit Finger, Maus und Tastatur bedienbar, Ziele ab 44 Pixeln, bei 360 × 740, 740 × 360 und 1910 × 900 ohne Rollen.
- [x] `npm run lint` und `npm run build` sind grün.

## Report-Back

Gebaut und lokal geprüft am 23.12.2026, **nicht ausgeliefert**. Geprüft in Chrome ohne Fenster gegen den gebauten Stand mit nachgebildeter Anmeldung, nicht auf einem Telefon.

### Belege

| Kriterium | Beleg |
|---|---|
| Beide Reihenfolgen, null Funde | Die Atelier-Regeln mit leerem Fundstand in beiden Reihenfolgen durchgerechnet: je zweimal auf 40 aufgefüllt, geflickt, Ort geschafft, Schluss fällig. Im Browser beide Erstwahlen geflickt und den Schluss aus einem vorbereiteten Stand erreicht. Ein durchgehender Lauf zu Fuß durch beide Orte steht aus. |
| Nie beide zugleich bezahlbar | Vor dem ersten Flicken sind nur die Dächer offen (höchstens 60 Fäden, Geschenk nur bis 40), zwei Stücke brauchen 80. |
| Neuladen | Mitten im Flicken, nach dem Flicken, während des Schlusses und nach „Weiter spielen“: kein zweites Geschenk, kein doppelter Kauf, Schluss nur einmal. Ein unlesbarer Stand beginnt von vorn. |
| Ein Text, ein Knopf | Im Raum eine Sprechblase und kein beschrifteter Knopf, in der Nahansicht eine Zeile und ein Knopf. Die freien Plätze tragen nur ihren Preis. |
| Bedienung und Größen | Finger, Maus, Leertaste, Escape und ein Klick ohne Drücken (Vorleseprogramme) geprüft. Alle Ziele ab 44 Pixeln, kein Rollen bei den drei Größen, keine Fehler in der Konsole. |
| Lint und Build | Beide grün. Der Build warnt für `atelier.scss` (5,72 kB, Schwelle 4 kB). |

### Abweichungen

- `probe-state.ts` enthält nur die Regeln über dem vorhandenen Spielstand (`probe-store.ts`), keinen zweiten Zustand und kein `collect`. Fäden und Knöpfe werden aus Funden, Geschenk und Gekauftem gerechnet, nie als Kontostand gespeichert.
- Zwirn hält die Tür auch beim zweiten Stück, sobald es ansteht (Plan: nur solange keines geflickt ist). So gibt es immer einen nächsten Zug.
- Das zweite Geschenk kommt erst, wenn der erste Ort geschafft ist. Mit eigenen Funden lässt sich das zweite Stück schon früher flicken.
- Neuladen im Atelier führt ins Atelier zurück.
- Einrichtung nutzt dieselbe Nahansicht mit dem Knopf „Aufstellen“ und drei neuen Zeilen: „Ein weiches Nest für Zwirn“, „Kleine Lichter für den Abend“, „Musik für das Atelier“.
- Wird „Flicken“ zu früh losgelassen, heißt der Knopf „Halten“.
- Der Fadenpreis trägt das Knäuel-Zeichen des Zählers statt einer Garnrolle.

### Ungeprüft

Telefon, Daumen-Halten, echtes Vorleseprogramm, Musik des Plattenspielers nach Gehör und das Tempo von Kamerablick und Farbwelle.
