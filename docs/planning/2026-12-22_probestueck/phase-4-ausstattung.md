# P4 · Bilder, Ton und Stimmen

## Kontext

[Regeln und Kontrakt](README.md) · [Figuren und Stilsatz](../2026-12-22_nachtatelier-kapitel-1/figuren.md), [Prompts für ChatGPT](../2026-12-22_nachtatelier-kapitel-1/prompts-chatgpt.md) Abschnitt „Romy für das Jump and Run“, vorhandene Figuren unter `data/themes/nachtatelier/_entwuerfe/` · Skills `krea2-bilder` und `vertonung`, `data/_authoring/image-tools/cutout.py`, `data/_authoring/ASSET_REQUIREMENTS.md` · `A/services/content.service.ts` (`assetUrl`), [ADR-029](../../decisions/029-geschuetzte-auslieferung.md), [CLIENTS.md](../../../data/_authoring/CLIENTS.md).

**Seitenansichten von Romy** (steht, vier Laufbilder, springt, gleitet mit Schirm, Arm nach oben), von Sascha am 23.12.2026 entschieden: zuerst lokal mit dem Skill `flux2-bilder` erzeugen, Referenz `romy_neutral.png`, Posen aus den Prompts. Weichen Gesicht, Hände oder Kleidung zwischen den Bildern ab, erzeugt Sascha in ChatGPT je Figur einen Bogen mit allen Posen, aus dem die Einzelbilder ausgeschnitten werden. Bis dahin mit dem Standbild arbeiten.

**Test am 23.12.2026:** Der lokale Weg trägt, ChatGPT-Bögen sind für Romy nicht nötig. Rohbilder mit grauem Grund liegen unter `data/themes/nachtatelier/_entwuerfe/romy_seite/` (steht, blinzelt, lauf1–4, springt, gleitet, gaehnt, handy, locke, sitzt). Gearbeitet hat: zuerst die stehende Seitenansicht aus `romy_neutral.png`, dann jede Pose mit dieser Seitenansicht als einziger Referenz, 1024 × 1024, je zwei Startwerte; Blinzeln mit `swap_expression.py --box 330,0,300`. Nacharbeit: `sitzt` kommt größer heraus (auf 0,68 verkleinern), bei `gaehnt` füllt `cutout.py` die Lücke zwischen Kinn und Hand grau zu.

**Lauf aus Teilen, von Sascha am 23.12.2026 zum Test gewählt:** Vier KI-Bilder ruckeln. Stattdessen rechnet ein Skript 12 Laufbilder aus einem Arm, einem Bein, einem Schuh und dem Oberkörper (`romy_seite_steht.png` und `romy_seite_ohnearm.png`), das Spiel spielt nur Bilder ab. Das hintere Bein und der hintere Arm sind abgedunkelte Kopien. Der Prototyp liegt als `rig_lauf.py` neben den Rohbildern, seine Teile-Umrisse und Gelenkpunkte gelten nur für diese beiden Bilder. Vor Gebrauch nach `data/_authoring/image-tools/` übernehmen. Sollen die Laufbilder später ins Inhaltsformat, muss die geplante Obergrenze von 6 auf mindestens 12 steigen.

**Bewegung (Wunsch von Sascha, 23.12.2026):** Die Figur steht nie starr. Im Stehen atmet sie und blinzelt, beim Laufen bewegt sich der ganze Körper (Arme im Wechsel, Oberkörper vorgeneigt, Wippen), nach längerem Stillstand kommen zufällig Langeweile-Szenen (gähnen, aufs Handy schauen, Locke drehen, hinsetzen). Jede Eingabe bricht sie sofort ab. Atmen, Wippen, Neigen und Stauchen beim Absprung rechnet der Code, dafür braucht es keine Bilder.

**3D-Test am 23.12.2026** (Aussehen, noch ohne Skelett): Bild zu 3D läuft lokal auf der RTX 3060 (ComfyUI-Vorlage `3d_pixal3d_trellis2_image_to_model`, Schalter auf Pixal3D, `Preview3DAdvanced` stumm, `Save3DAdvanced` durch `SaveGLB` ersetzt, Modelle unter `ComfyUI-Shared/models`). Die Ganzkörperfigur aus der A-Pose taugt, ihr Gesicht und ihre Haare nicht. Ein eigener Lauf nur mit dem Kopf aus `romy_neutral.png` trifft die Vorlage gut: Kopf und Körper also getrennt erzeugen und in Blender zusammensetzen (`C:\Users\sasch\develop\.tools\blender`). Ansichten und Modelle liegen unter `data/themes/nachtatelier/_entwuerfe/romy_3d/`. Offen: Zusammensetzen, Netz verkleinern (je 700 000 Dreiecke), Skelett, Bewegungen, Licht.

## Umsetzung

- [ ] Figuren freistellen und einheitlich zuschneiden: Romy, Zwirn, Schnittling. Füße am unteren Rand, Blick nach rechts, gleiche Größe.
- [ ] Zuerst **ein** fertiges Standbild einer Dachszene im Stil des Nachtateliers bauen (Fassade, Hintergründe, Romy) und Sascha zeigen. Erst nach „so soll es aussehen“ entstehen die übrigen Bilder. Grund: Die Formen aus P1 fand er „hässlich und austauschbar“.
- [ ] Mit `krea2-bilder` und dem Stilsatz wörtlich davor: fünf Hausfassaden mit gerader Dachkante, Turm, Hof, je Abschnitt ein ferner und ein naher Hintergrund und ein freigestellter Vordergrund, Atelierraum, dazu Schirm und Laterne je kaputt und geflickt, drei Einrichtungsstücke, Faden, Knopf, Markise, Kamin, Nähkästchen (zu und offen), Kiste, Nadelmagnet, Flitzeschuhe, Riesenknopf. Jedes Bild ansehen, keine Schrift im Bild.
- [ ] Bilder liegen auf den Kacheln, die Kollision bleibt in Kacheln. Dachkante und Lauffläche stimmen auf zwei Pixel überein.
- [ ] Hintergründe und Vordergrund liegen auf den Parallax-Ebenen aus P2 und wandern in deren Tempo, bei reduzierter Bewegung gar nicht.
- [ ] Die Laufbilder wechseln nach gelaufener Strecke. Wie sie entstehen, ist offen: Vier KI-Bilder (hakelig) und der Lauf aus Teilen (Gliedmaßen wirken seltsam) sind am 23.12.2026 von Sascha verworfen. Entschieden am 23.12.2026: Romys 3D-Figur und ihre Bewegungen entstehen in einer eigenen Station (siehe [AGENTS.md](../../../AGENTS.md), „Charaktere mit Blender“). Liegen die Bilder bei Phase 4 noch nicht vor, wippt das Standbild.
- [ ] Bewegung im Stand und beim Laufen wie oben beschrieben. Die erste Langeweile-Szene nach rund acht Sekunden ohne Eingabe, bei reduzierter Bewegung steht das Standbild.
- [ ] Neun Zeilen mit `vertonung` aufnehmen (Romy Mia, Zwirn Felix) und Sascha je eine Probe geben, bevor alle entstehen. Klänge aus P1 und Laufmusik aus P1b behalten, Plattenspielermusik als einfache WebAudio-Schleife selbst entwerfen.
- [ ] Nach Freigabe eine private Welt „Probestück Altstadt“ per MCP anlegen, deren Missionen alle Bilder und Aufnahmen verwenden, veröffentlichen und nur mit `aalphones` teilen. `/probe` lädt über `assetUrl` und eine Zuordnung Name zu Asset-ID in `A/features/probe/assets.ts`. Ohne Zugriff oder bei fehlendem Bild gelten die gezeichneten Formen.
- [ ] Laden mit Fortschritt vor dem ersten Schritt, zuerst nur die Dächer, der Rest im Hintergrund. Nach Freigabe ausliefern.

## Abnahmekriterien

- [ ] Kein Bild und keine Aufnahme ist ohne Anmeldung abrufbar (Probe ohne Cookie ergibt 401 oder 403) oder liegt im gebauten Frontend.
- [ ] Figur und Dach passen zusammen: kein Schweben, kein Einsinken.
- [ ] Die Dächer starten auf dem Telefon mit höchstens 6 MB Übertragung. Bildrate wie in P2.
- [ ] Ton aus schaltet alles stumm, jede Zeile steht zusätzlich in der Sprechblase.
- [ ] `npm run lint` und `npm run build` sind grün.

## Report-Back

**Zwischenstand 23.12.2026, wartet auf Sascha:**

- Code für Bilder, Aufnahmen, „Ton“, Stehbewegungen und Plattenspielermusik ist gebaut und gepusht (`039768c`, Häuserreihen `e30c98e`), `npm run lint` und `npm run build` grün. Nicht im Browser geprüft. Ohne Welt (`PROBE_WORLD_ID = null`) gelten die gezeichneten Formen.
- Sascha hat den Stil des Standbilds und beide Stimmproben (Mia, Felix) freigegeben. Turm im Vordergrund und zu große Häuser sind geändert, die Dächer bestehen aus abgeschlossenen Häusern. Auf Saschas Wunsch hat jedes Haus links und rechts seinen Abschluss, Einzelhäuser stehen dicht mit schmalem Schlitz (damit er nicht wie eine Sprunglücke wirkt), und jedes zweite breite Dachstück trägt eine zusammengebaute Reihe aus zwei oder drei Häusern. Gestapelte Dächer und Aufbauten sind ersetzt (`0621994`): nach Saschas Vorgabe entsteht Höhe durch hohe Häuser, die dahinter stehen und deren First der obere Weg ist; ein Haus mit Durchgang ist vom First bis zum Boden ein Bild, der Glockenturm ist innen aus Stein. Die Vorschauen (Artefakte „standbild-dachszene“, „daecher-uebersicht“ und „daecher-hohe-haeuser“) zeichnet der Spielcode selbst in Chrome, ohne Figurenlogik, Funde und Vordergrund. Sascha hat diesen Stand abgelehnt: in der Mitte wirken Häuser weiter gestapelt und abgeschnitten, sie sollen immer als Ganzes nebeneinanderstehen. Das geht mit dem jetzigen Dächer-Level nicht (Durchgänge, Brettertreppe, Aufwindschacht liegen über- und voreinander); Entwurf für einen Umbau im Artefakt „entwurf-ganze-haeuser“, Entscheidung offen. Die Deko-Schornsteine im Vordergrund sind auf Saschas Wunsch fast schwarz.
- Alle 53 Bilder (zusammen 1,57 MB) und neun Aufnahmen sind fertig und liegen außerhalb von Git im Verwalter-Arbeitsordner `79c45fd6/.scratchpad/906974ac-…` unter `bild/fertig/` und `ton/`. Die Dateinamen entsprechen den Namen in `assets.ts`. Die Aufnahmen außer den zwei Proben hat niemand angehört.
- Blockiert: Die MCP-Verbindung `questoria` hat weder `assets:write` (Medien hochladen) noch `world:share`. Neu verbinden in Claude Code über `/mcp` → `questoria` → „Authenticate“ und die Rechte auf der Zustimmungsseite wählen. Teilen entfällt, wenn das verbundene Konto `aalphones` selbst ist.
- Danach offen: private Welt (eigene Freigabe), `assets.ts` füllen, Abrufprobe ohne Cookie, Transfergröße und Bildrate, Auslieferung (eigene Freigabe).
- Abweichung: einen freigestellten Vordergrund bekommen nur die Dächer, Turm und Hof haben keine Vordergrund-Ebene.
