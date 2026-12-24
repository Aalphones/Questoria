# P4 · Bilder, Ton und Stimmen

## Kontext

[Regeln und Kontrakt](README.md) · [Figuren und Stilsatz](../../../planning/2026-12-22_nachtatelier-kapitel-1/figuren.md), [Prompts für ChatGPT](../../../planning/2026-12-22_nachtatelier-kapitel-1/prompts-chatgpt.md) Abschnitt „Romy für das Jump and Run“, vorhandene Figuren unter `data/themes/nachtatelier/_entwuerfe/` · Skills `krea2-bilder` und `vertonung`, `data/_authoring/image-tools/cutout.py`, `data/_authoring/ASSET_REQUIREMENTS.md` · `A/services/content.service.ts` (`assetUrl`), [ADR-029](../../../decisions/029-geschuetzte-auslieferung.md), [CLIENTS.md](../../../../data/_authoring/CLIENTS.md).

**Seitenansichten von Romy** (steht, vier Laufbilder, springt, gleitet mit Schirm, Arm nach oben), von Sascha am 23.12.2026 entschieden: zuerst lokal mit dem Skill `flux2-bilder` erzeugen, Referenz `romy_neutral.png`, Posen aus den Prompts. Weichen Gesicht, Hände oder Kleidung zwischen den Bildern ab, erzeugt Sascha in ChatGPT je Figur einen Bogen mit allen Posen, aus dem die Einzelbilder ausgeschnitten werden. Bis dahin mit dem Standbild arbeiten.

**Test am 23.12.2026:** Der lokale Weg trägt, ChatGPT-Bögen sind für Romy nicht nötig. Rohbilder mit grauem Grund liegen unter `data/themes/nachtatelier/_entwuerfe/romy_seite/` (steht, blinzelt, lauf1–4, springt, gleitet, gaehnt, handy, locke, sitzt). Gearbeitet hat: zuerst die stehende Seitenansicht aus `romy_neutral.png`, dann jede Pose mit dieser Seitenansicht als einziger Referenz, 1024 × 1024, je zwei Startwerte; Blinzeln mit `swap_expression.py --box 330,0,300`. Nacharbeit: `sitzt` kommt größer heraus (auf 0,68 verkleinern), bei `gaehnt` füllt `cutout.py` die Lücke zwischen Kinn und Hand grau zu.

**Lauf aus Teilen, von Sascha am 23.12.2026 zum Test gewählt:** Vier KI-Bilder ruckeln. Stattdessen rechnet ein Skript 12 Laufbilder aus einem Arm, einem Bein, einem Schuh und dem Oberkörper (`romy_seite_steht.png` und `romy_seite_ohnearm.png`), das Spiel spielt nur Bilder ab. Das hintere Bein und der hintere Arm sind abgedunkelte Kopien. Der Prototyp liegt als `rig_lauf.py` neben den Rohbildern, seine Teile-Umrisse und Gelenkpunkte gelten nur für diese beiden Bilder. Vor Gebrauch nach `data/_authoring/image-tools/` übernehmen. Sollen die Laufbilder später ins Inhaltsformat, muss die geplante Obergrenze von 6 auf mindestens 12 steigen.

**Bewegung (Wunsch von Sascha, 23.12.2026):** Die Figur steht nie starr. Im Stehen atmet sie und blinzelt, beim Laufen bewegt sich der ganze Körper (Arme im Wechsel, Oberkörper vorgeneigt, Wippen), nach längerem Stillstand kommen zufällig Langeweile-Szenen (gähnen, aufs Handy schauen, Locke drehen, hinsetzen). Jede Eingabe bricht sie sofort ab. Atmen, Wippen, Neigen und Stauchen beim Absprung rechnet der Code, dafür braucht es keine Bilder.

**3D-Test am 23.12.2026** (Aussehen, noch ohne Skelett): Bild zu 3D läuft lokal auf der RTX 3060 (ComfyUI-Vorlage `3d_pixal3d_trellis2_image_to_model`, Schalter auf Pixal3D, `Preview3DAdvanced` stumm, `Save3DAdvanced` durch `SaveGLB` ersetzt, Modelle unter `ComfyUI-Shared/models`). Die Ganzkörperfigur aus der A-Pose taugt, ihr Gesicht und ihre Haare nicht. Ein eigener Lauf nur mit dem Kopf aus `romy_neutral.png` trifft die Vorlage gut: Kopf und Körper also getrennt erzeugen und in Blender zusammensetzen (`C:\Users\sasch\develop\.tools\blender`). Ansichten und Modelle liegen unter `data/themes/nachtatelier/_entwuerfe/romy_3d/`. Offen: Zusammensetzen, Netz verkleinern (je 700 000 Dreiecke), Skelett, Bewegungen, Licht.

## Umsetzung

- [x] Figuren freistellen und einheitlich zuschneiden: Romy, Zwirn, Schnittling. Füße am unteren Rand, Blick nach rechts, gleiche Größe.
- [x] Zuerst **ein** fertiges Standbild einer Dachszene im Stil des Nachtateliers bauen (Fassade, Hintergründe, Romy) und Sascha zeigen. Erst nach „so soll es aussehen“ entstehen die übrigen Bilder. Grund: Die Formen aus P1 fand er „hässlich und austauschbar“.
- [x] Mit `krea2-bilder` und dem Stilsatz wörtlich davor: fünf Hausfassaden mit gerader Dachkante, Turm, Hof, je Abschnitt ein ferner und ein naher Hintergrund und ein freigestellter Vordergrund, Atelierraum, dazu Schirm und Laterne je kaputt und geflickt, drei Einrichtungsstücke, Faden, Knopf, Markise, Kamin, Nähkästchen (zu und offen), Kiste, Nadelmagnet, Flitzeschuhe, Riesenknopf. Jedes Bild ansehen, keine Schrift im Bild.
- [ ] Bilder liegen auf den Kacheln, die Kollision bleibt in Kacheln. Dachkante und Lauffläche stimmen auf zwei Pixel überein.
- [ ] Hintergründe und Vordergrund liegen auf den Parallax-Ebenen aus P2 und wandern in deren Tempo, bei reduzierter Bewegung gar nicht.
- [ ] Die Laufbilder wechseln nach gelaufener Strecke. Wie sie entstehen, ist offen: Vier KI-Bilder (hakelig) und der Lauf aus Teilen (Gliedmaßen wirken seltsam) sind am 23.12.2026 von Sascha verworfen. Entschieden am 23.12.2026: Romys 3D-Figur und ihre Bewegungen entstehen in einer eigenen Station (siehe [AGENTS.md](../../../../AGENTS.md), „Charaktere mit Blender“). Liegen die Bilder bei Phase 4 noch nicht vor, wippt das Standbild.
- [ ] Bewegung im Stand und beim Laufen wie oben beschrieben. Die erste Langeweile-Szene nach rund acht Sekunden ohne Eingabe, bei reduzierter Bewegung steht das Standbild.
- [x] Neun Zeilen mit `vertonung` aufnehmen (Romy Mia, Zwirn Felix) und Sascha je eine Probe geben, bevor alle entstehen. Klänge aus P1 und Laufmusik aus P1b behalten, Plattenspielermusik als einfache WebAudio-Schleife selbst entwerfen.
- [x] Nach Freigabe eine private Welt „Probestück Altstadt“ per MCP anlegen, deren Missionen alle Bilder und Aufnahmen verwenden, veröffentlichen und nur mit `aalphones` teilen. `/probe` lädt über `assetUrl` und eine Zuordnung Name zu Asset-ID in `A/features/probe/assets.ts`. Ohne Zugriff oder bei fehlendem Bild gelten die gezeichneten Formen.
- [x] Laden mit Fortschritt vor dem ersten Schritt, zuerst nur die Dächer, der Rest im Hintergrund. Nach Freigabe ausliefern.

## Abnahmekriterien

- [x] Kein Bild und keine Aufnahme ist ohne Anmeldung abrufbar (Probe ohne Cookie ergibt 401 oder 403) oder liegt im gebauten Frontend.
- [ ] Figur und Dach passen zusammen: kein Schweben, kein Einsinken.
- [ ] Die Dächer starten auf dem Telefon mit höchstens 6 MB Übertragung. Bildrate wie in P2.
- [ ] Ton aus schaltet alles stumm, jede Zeile steht zusätzlich in der Sprechblase.
- [x] `npm run lint` und `npm run build` sind grün.

## Report-Back

**P4b, Stand 24.12.2026: Bilder und Aufnahmen sind in der privaten Welt, das Frontend mit der Zuordnung ist ausgeliefert (`eb64a07`). Angemeldet im Spiel hat es noch niemand gesehen.**

- **Welt:** „Probestück Altstadt“ (`6ec32088ff6a4c49fb076aa6775fd507`, Release `03189645aea4ef0559318ed5674d1019`) mit 53 Bildern, neun Aufnahmen und einem zusätzlichen Kartensymbol. Das verbundene Konto ist `aalphones`, das Teilen entfiel.
- **Abrufprobe ohne Cookie:** Katalog 401, alle 63 Medienadressen 403. Im Build liegen keine `.webp`- und `.mp3`-Dateien.
- **Übertragung:** gerechnet, nicht auf dem Telefon gemessen. Gesamtes Frontend (2,03 MB unkomprimiert), alle Bilder (1,50 MB vor dem Verkleinern auf dem Server) und alle Aufnahmen (0,34 MB) ergeben zusammen unter 4 MB, die Grenze von 6 MB hält damit auch beim Laden von allem.
- **In der Galaxie sichtbar:** als eigene Welt erscheint sie bei `aalphones` mit einer Mission, die nur die Medien bindet und kein Spiel ist.
- **Liegengeblieben:** eine nie veröffentlichte erste Welt gleichen Titels (`7484e4b3684e4662690cb33a8b983569`, Status reserviert, für Spieler unsichtbar). Ein Kartenpunkt verwies auf eine selbst gewählte Missions-Kennung, die der Server nicht anlegt, und ließ sich danach nicht mehr ändern. Ein Löschwerkzeug gibt es nicht.
- **Nicht geprüft:** Anzeige im Spiel mit Anmeldung (Bilder auf den Kacheln, Parallax, Standbild-Bewegung, „Ton aus“, Ladefortschritt), Bildrate, die sieben ungehörten Aufnahmen.
- **Turm und Hof** wurden mit dem Spielcode und den Bildern gerendert, nicht umgebaut ([Befund](FINDINGS.md)).

**Stand 23.12.2026: Code auf questoria.info, Bilder und Aufnahmen noch nicht.** Ohne Welt (`PROBE_WORLD_ID = null`) zeigt `/probe` die gezeichneten Formen.

- **Ausgeliefert** (nur Frontend, `659c6ce`): auf questoria.info läuft der gebaute Stand, `/api/health` meldet die Datenbank verbunden, im Build liegen keine `.webp`- und `.mp3`-Dateien. Nicht auf dem Telefon gespielt, nicht im Browser auf dem Server durchgeklickt.
- **Dächer neu gebaut:** jedes Haus ist ein ganzes Bild und steht für sich auf dem Boden, Höhe entsteht nur durch höhere Häuser, die Turmluke hängt an einem Ballon. Entfallen sind die Durchgänge durch Häuser (Geheimgang am Theater, dunkler Gang im Atelierhaus) und die Brettertreppe. `tools/platformer/probe.cjs` meldet „Alles erreicht“, `npm run lint` und `npm run build` sind grün. Den Umbau hat Sascha so freigegeben, das Ergebnis selbst noch nicht gesehen (Artefakte „daecher-uebersicht“, „daecher-ballon“, „standbild-dachszene“).
- **Fertig und außerhalb von Git:** 53 Bilder und neun Aufnahmen im Verwalter-Arbeitsordner `79c45fd6/.scratchpad/906974ac-4739-47bc-893f-b07e20e5b258/` unter `bild/fertig/` und `ton/`. Die Dateinamen entsprechen den Namen in `assets.ts`. Stil und die zwei Stimmproben (Mia, Felix) sind freigegeben, die übrigen sieben Aufnahmen hat niemand angehört.
- **Offen, neue Station P4b:** private Welt „Probestück Altstadt“ anlegen, hochladen, veröffentlichen, nur mit `aalphones` teilen (am 23.12.2026 freigegeben), `assets.ts` füllen, erneut ausliefern, Abrufprobe ohne Cookie, Transfergröße und Bildrate. In dieser Sitzung fehlten die Upload- und Teilen-Werkzeuge: die Rechte kamen erst nach ihrem Start dazu.
- **Nur gebaut, nicht geprüft:** Bilder auf den Kacheln, Parallax-Ebenen, Standbild-Bewegung, „Ton aus“ und Ladefortschritt lassen sich erst mit der Welt im Spiel abnehmen.
- **Abweichungen:** Romys Laufbilder fehlen, das Standbild wippt. Einen freigestellten Vordergrund haben nur die Dächer. Turm und Hof setzen ihre Häuser noch aus Spalten zusammen und wirken gestapelt ([Befund](FINDINGS.md)).
