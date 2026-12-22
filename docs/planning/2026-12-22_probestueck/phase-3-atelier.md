# P3 · Das Atelier und die Wahl

## Kontext

[Regeln und Kontrakt](README.md) mit Preisen und Zeilen · Ergebnis von [P2](phase-2-daecher.md) · `A/features/probe/`, `docs/conventions/{angular,css}.md`. Ein Entwurf existiert nicht, der Aufbau unten gilt.

## Aufbau

- Das Atelier ist ein Raum über den ganzen Bildschirm, kein Menü. Romy steht darin, Zwirn sitzt auf dem Tisch. Links hängt der kaputte Schirm, rechts steht die kaputte Laterne, in der Mitte der Nähtisch, hinten das Fenster mit Blick auf die Dächer. Das Fenster zeigt, welche Häuser schon bunt sind.
- Antippen eines Gegenstands: Er kommt groß nach vorn, darunter eine kurze Bewegungsszene von drei Sekunden (Romy gleitet, Romy leuchtet), eine Zeile Text („Trägt dich durch die Luft“, „Zeigt, was im Dunkeln liegt“) und **ein** Knopf „Flicken“ mit dem Preis in Garnrollen. Danebentippen legt ihn zurück.
- Drei freie Plätze für Zwirns Nest, Lichterkette und Plattenspieler sind als gestrichelter Umriss zu sehen, der Preis in Knöpfen steht daran.
- Die Tür rechts führt hinaus. Solange ein Stück bezahlbar und keines geflickt ist, wartet Zwirn davor und zeigt auf den Tisch.

## Umsetzung

- [ ] `A/features/probe/atelier/` als Angular-Komponente mit echten Knöpfen über dem Bild, damit Tastatur und Vorlesen funktionieren. Fokus wandert beim Öffnen auf „Flicken“ und danach zurück.
- [ ] `A/features/probe/probe-state.ts`: ein Zustand mit Fäden, gesammelten IDs, Knöpfen, geflickten Stücken, Einrichtung, Abschnitt und Haltepunkt, dazu reine Funktionen `collect`, `repair`, `furnish`, `topUp`. Gespeichert wird bei Haltepunkt, Tür und Kauf. Unlesbarer Stand beginnt von vorn.
- [ ] `topUp`: Beim Betreten des Ateliers füllt Zwirn auf 40 Fäden auf, wenn noch ein Stück offen ist. Sichtbar als Geschenk, nicht als Fehlbetrag.
- [ ] Flicken als kleine Handlung: Finger oder Taste gedrückt halten, der Faden näht in 1,5 Sekunden entlang der Bruchstelle, die Naht leuchtet auf, das Stück springt Romy in die Hand. Loslassen hält nur an.
- [ ] Nach dem Flicken verändert sich der Raum dauerhaft: Das Stück hängt leuchtend an der Wand, ein Fenster mehr brennt, das Dach des Ateliers ist von außen größer.
- [ ] Erstes Hinausgehen mit einer neuen Kraft: Die Kamera schwenkt eine Sekunde auf den passenden Ort. Kein Text.
- [ ] Schluss, sobald beide Orte fertig sind und Romy das Atelier verlässt: Farbwelle über die ganze Altstadt, Fenster gehen reihum an, dann der graue Turm mit dem Schatten. Danach „Weiter spielen“ und „Von vorn“.

## Abnahmekriterien

- [ ] Beide Reihenfolgen laufen bis zum Schluss durch, auch mit null freiwillig gesammelten Fäden.
- [ ] Zu keinem Zeitpunkt sind beide Stücke zugleich bezahlbar, bevor eines geflickt ist.
- [ ] Neuladen im Atelier, mitten im Flicken und nach dem Schluss verliert und verdoppelt nichts.
- [ ] Im Atelier stehen nie mehr als ein Textblock und ein beschrifteter Knopf zugleich.
- [ ] Alles ist mit Finger, Maus und Tastatur bedienbar, Ziele ab 44 Pixeln, bei 360 × 740, 740 × 360 und 1910 × 900 ohne Rollen.
- [ ] `npm run lint` und `npm run build` sind grün.

## Report-Back
