# Phase 4 · Jump and Run: spielbares Level mit Fragentoren

## Kontext

[Kontrakt](README.md#platformer) und [Checkliste je Typ](README.md#gemeinsam-für-alle-drei-typen) · Ergebnis von Phase 3 · `A/ui/galaxy-canvas/` (Canvas, Größenanpassung, Farben), `A/features/events/pokemon-catch/pokemon-catch.ts` (Zeiger außerhalb von Angular, Aufräumen), `A/features/episode/{episode.scss,episode-run.ts}`, `A/services/narration.service.ts`, `docs/conventions/{angular,css,php}.md`, [ADR-017](../../decisions/017-vollbild-doktrin.md). Die lokale Umgebung mit Entwurfsvorschau steht in den [M3-Befunden](../../archive/2026-12/2026-12-20_questoria-2-m3/FINDINGS.md) unter „Browserumgebung der Phase 10“.

## Aufbau der Oberfläche

Ein Entwurf existiert nicht, dieser Aufbau gilt:

- Das Spiel füllt die ganze Bühne. Sichtbar sind alle zehn Zeilen und mindestens zehn Spalten, die Kachelgröße ist `min(Höhe / 10, Breite / 10)`. Bleibt im Hochformat Höhe übrig, liegt das Level über den Steuerknöpfen.
- Oben links Pause, daneben die Sammelstücke („3 von 8“), oben rechts die Fortschrittspunkte der Aufgabe.
- Oben mittig erscheint am Tor eine Fragekarte mit Vorleseknopf, höchstens 30 Prozent der Höhe. Antworttexte und Bilder stehen auf den Blöcken im Level.
- Unten links zwei Knöpfe für links und rechts, unten rechts ein größerer für den Sprung, je mindestens 72 Pixel. Sie erscheinen, sobald eine Berührung erkannt wird.

## Umsetzung

- [ ] `platformer.ts` mit Canvas, Steuerung und Anzeigen, `renderer.ts` zeichnet einfache Formen in den Farben des Designs. Die Schleife läuft außerhalb von Angular, sammelt Zeit in festen Schritten, verarbeitet höchstens 0,1 Sekunden je Bild und zeichnet gemittelte Lagen. Nur Ereignisse aus `step` setzen Signale.
- [ ] Kamera mit einem Drittel Vorlauf in Laufrichtung, weich und an den Levelrändern begrenzt. Bei reduzierter Bewegung ohne Vorlauf und Nachschwingen.
- [ ] Eingaben: Pfeile oder A und D, Sprung mit Leertaste, Pfeil hoch oder W, Pause mit Escape. Knöpfe halten den Zeiger fest und erlauben gleichzeitiges Laufen und Springen. Bei `pointercancel`, Fokusverlust und verdecktem Tab alle Eingaben lösen und pausieren. Browsergesten und Textauswahl auf der Bühne unterbinden.
- [ ] Startkarte „Los geht’s“ mit je einer Zeile zur erkannten Steuerung.
- [ ] Tor: Beim Auslöser die Frage zeigen und im Vorlesemodus sprechen. Falsch: Block wackelt, „Probier einen anderen“. Richtig: Schranke öffnet, Karte verschwindet. Eine Live-Region nennt Frage, Antworten mit Lage und Ergebnis.
- [ ] Rücklauf zum Haltepunkt mit Ausblenden (300 Millisekunden) und einer Sekunde Schonzeit. Pausenmenü mit „Weiterspielen“, „Hilf mir rüber“ und „Zum letzten Haltepunkt“.
- [ ] Gesichert werden `checkpoint`, `gates` (offene Tore), `choices` (erste Wahl je Tor), `mistakes` und `items`, nur bei Haltepunkt, Antwort und Ziel. Fortsetzen beginnt am Haltepunkt mit der Startkarte.
- [ ] Ziel: „Geschafft!“ mit Zahl der Sammelstücke und „Weiter“. `finish` genau einmal, `retries` ist die Zahl falscher Antworten.
- [ ] `episode.scss`: Die gestreckte Bühne zusätzlich über eine allgemeine Klasse `event--fill` auslösen, nicht über den Komponentennamen.
- [ ] Alle 13 Punkte der Checkliste. `VariantRules::config` prüft bei festen Werten die Form wie `parseLevel`, Zahl der Tore und Antworten und `correct_index`. `DataFlow` lehnt auch je Tor eine feste Aufnahme bei dynamischer Frage ab. `voice_lines.py` sammelt jede Torfrage und schreibt den Pfad an dieselbe Stelle zurück. Medienrollen: Feld `prop`, dazu `background` bei diesem Typ auch in ausgelagerten Dateien.

## Abnahmekriterien

- [ ] Das Level aus dem Kontrakt spielt in der Entwurfsvorschau mit Finger, Maus und Tastatur ins Ziel, im Hoch- und Querformat ab 360 Pixel Breite.
- [ ] Laufen halten und springen geht gleichzeitig mit zwei Fingern. Nach Tabwechsel läuft keine Eingabe weiter und die Figur steht.
- [ ] Neuladen hinter dem Tor beginnt am letzten Haltepunkt, das Tor bleibt offen und der Fehler gezählt.
- [ ] Mit „Hilf mir rüber“ ist das Level ohne eigenen Sprung zu schaffen, die Frage muss beantwortet werden.
- [ ] Zehnmal öffnen und verlassen hinterlässt keine laufende Schleife.
- [ ] Ein Probelauf auf einem echten Tablet oder Telefon ist mit Gerät, Bildrate und Eindruck festgehalten. Geänderte Sprungwerte sind nachgerechnet und überall nachgezogen.
- [ ] `composer lint`, `npm run lint` und `npm run build` sind grün, `tools/m3/run.sh` besteht.

## Report-Back
