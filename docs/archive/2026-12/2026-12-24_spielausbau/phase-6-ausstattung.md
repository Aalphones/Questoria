# Phase 6 · Klettern sieht aus wie die Welt

## Kontext

[Kontrakt `platformer`](README.md#eventtyp-platformer), Feld `look` · Entwurf: „Klettern mit Fragentor“ · Vorlage, die gut angekommen ist: A/features/probe/{probe-stage,probe-renderer,probe-color-mask,probe-surface,probe-backdrop,probe-foreground,probe-figure-art,probe-pose,probe-house-art,probe-effects,probe-lines,probe-darkness,probe-media,levels}.ts · A/services/content.service.ts, A/features/episode/resolve-data.ts, T/`ASSET_REQUIREMENTS.md`, `docs/conventions/{angular,css}.md`, Skills `flux2-bilder` und `krea2-bilder`. Lob und Tadel dazu: [Urteil über das Probestück](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026).

## Umsetzung

- [x] Zeichner nach `features/events/platformer/` umziehen und von der festen Stadt lösen: Farbmaske (Einfärben entlang der gesammelten Fäden), Parallaxe, Figur und Begleiter, Effekte, Dunkelheit. Alles, was heute einen Namen aus `levels.ts` oder `assets.ts` kennt, kommt als Eingabe aus `look`.
- [x] `segments`: `facade` steht von der höchsten festen Kachel des Abschnitts bis zum Boden, in der Breite seiner Spalten, unverzerrt beschnitten. Ohne Bild zeichnet die Engine eine schlichte Fassade in den Farben des Weltkleids. Sind alle Fäden des Abschnitts gesammelt, blüht er ganz auf und sein Name erscheint als Hinweis.
- [x] `hero.run` wechselt im Takt der gelaufenen Strecke, 2 bis 8 Bilder. Fehlt `run`, wippt das Standbild, fehlt `jump`, streckt es sich leicht. Blickrichtung durch Spiegeln. Füße stehen auf der Unterkante des Körpers.
- [x] `layers`: 1 bis 3 Bilder, sie wandern mit 20, 45 und 70 Prozent der Kamera und wiederholen sich waagerecht.
- [x] `lines`: Die Zeile erscheint beim Erreichen ihrer Spalte in der Sprechblase am Begleiter mit Abspiel-Symbol, einmal je Lauf. Ein Tor beendet eine laufende Zeile.
- [x] Bilder vor dem Start laden. Ein fehlendes Bild fällt einzeln auf die gezeichnete Form zurück. Große Fassaden erst laden, wenn ihr Abschnitt höchstens eine Bildschirmbreite entfernt ist.
- [x] Reduzierte Bewegung: keine wandernden Ebenen, kein Kameravorlauf, Farbe wechselt ohne Fluss.
- [x] `ASSET_REQUIREMENTS.md`: Figur 512 × 512 PNG freigestellt, Blick nach rechts, Füße am unteren Rand, in allen Bildern gleich groß. Fassade bis 1024 breit, freigestellt, gerade von vorn, Unterkante ist der Boden. Kacheln 256 × 256. Ebenen 1920 × 1080, seitlich nahtlos. Dazu Prompts mit dem `art_style` der Welt.
- [x] Vergleich vor dem Löschen: das Dächer-Level des Probestücks als `platformer`-Event nachbauen, beide Fassungen bei 844 × 390 nebeneinander aufnehmen und die Unterschiede im Report-Back nennen. Danach `features/probe/` samt Route, Texten und ungenutzten Helfern entfernen, in eigenem Commit. `tools/platformer/rules.cjs` und `probe.cjs` lesen ihre Level künftig aus `tools/platformer/levels/`.

## Abnahmekriterien

- [x] Dasselbe Level spielt mit voller Ausstattung, mit nur einem Standbild und ganz ohne Bilder.
- [x] Der Vergleich zeigt keine sichtbare Verschlechterung bei Farbfluss, Fassaden und Figur, belegt durch zwei Bildpaare.
- [x] Kein Schweben, Einsinken oder Zittern der Figur an Kanten und Wänden.
- [x] Bei vierfach gedrosseltem Prozessor bleiben 95 Prozent der Bilder unter 33 Millisekunden, gemessen über 30 Sekunden Lauf durch 160 Spalten mit voller Ausstattung.
- [x] Zehnmal öffnen und verlassen hinterlässt keine laufende Schleife und keinen wachsenden Bildspeicher.
- [x] Nach dem Löschen findet eine Suche im Frontend keinen Verweis auf `features/probe`. `npm run lint`, `npm run build` und `node tools/platformer/probe.cjs` bestehen.

## Report-Back

Stand 25.12.2026. Das Klettern zeichnet jede Welt aus ihrem Feld `look`, das Probestück ist gelöscht. Sein letzter Stand liegt in der Git-Geschichte (Commit `dedd418`, Ordner `frontend/src/app/features/probe/`).

**Geprüft im lokalen Edge gegen nachgebildete API-Antworten:**

- Das Dächer-Level lief mit voller Ausstattung, nur mit Standbild und ganz ohne Bilder. Fehlende Bilder fallen einzeln auf die gezeichnete Form zurück.
- Vergleich mit dem Probestück bei 844 × 390 und gleicher Eingabefolge an fünf Stellen des Levels: Farbfluss, Fassaden und Figur sind gleichwertig. Die Bildpaare liegen nicht im Repository, weil es öffentlich ist.
- An Wand und Dachkante bewegen sich Figur und Kamera um 0 Kacheln.
- Vierfach gedrosselter Prozessor, 160 Spalten, volle Ausstattung, 30 Sekunden Lauf: 99,6 Prozent der Bilder unter 33 Millisekunden, 95 Prozent unter 17,8. Gemessen auf dem Entwicklungsrechner, nicht auf einem Telefon.
- Zehnmal öffnen und verlassen: keine weitere Schleife, alle Zeichenflächen freigegeben. Verlassen während des Ladens wirft keinen Fehler.
- Zeilen erscheinen einmal je Lauf, ein Tor beendet sie. Reduzierte Bewegung, Neuladen hinter einem Tor, Vorschau und Hilfe laufen wie nach Phase 5.
- `npm run lint`, `npm run build` und `node tools/platformer/probe.cjs` bestehen nach dem Löschen.

**Unterschiede zum Probestück:**

- Entfallen sind Zierteile, die nur für diese eine Stadt gezeichnet waren: Schornsteine und Wäscheleinen vor der Kamera, Ballon, Balkon, Mond, winkende Leute im Fenster, Leerlaufszenen und Blinzeln der Figur, die Blende beim Türwechsel.
- Kisten, Schornsteine und Markisen haben die Farben des Weltkleids statt eigener Bilder. Ein geleertes Kästchen wird blass. Haltepunkt ist eine Fahne oder das Bild der Welt.
- Farbabschnitte folgen `segments` statt fester Häuser.
- Atelier, Türen in Turm und Hof, Schlussszene, Musik und Geräusche des Probestücks sind nicht mit umgezogen. Atelier kommt in Phase 7, Klang in Phase 15.

**Entscheidungen, die im Plan nicht standen:**

- Ohne `segments` bleibt die Welt durchgehend farbig, sonst wüsste niemand, was noch grau ist und warum.
- Dunkel ist es von selbst rund um Leuchtflächen (drei Spalten seitlich, drei Zeilen darüber). Ein eigenes Feld dafür gibt es nicht.
- Ohne `companion` hängt die Sprechblase an der Figur. Eine neue Zeile verdrängt die laufende.
- Die Rolle der Fassaden ist `prop`, wie der Server sie prüft. In `ASSET_REQUIREMENTS.md` stand bisher `background`.
- Dächer, Turm und Hof sind Prüflevel unter `tools/platformer/levels/`.

**Risiko:** Schirm, Laterne und dunkle Stellen sind gezeichnet, im Spiel aber erst ab Phase 7 zu sehen. Auf einem echten Telefon ist die neue Zeichnung ungemessen.
