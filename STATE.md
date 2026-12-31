# STATE

**Lernmechaniken-Gesamtpaket ausgeliefert (31.12.2026, auf questoria.info, ungeprüft):** Commit `5358bdb1` mit Migration 062 (angewandt, Leitfaden „lernaufgaben“ Version 4). Auf Saschas Wunsch ohne vorherige Proben, Lint oder Datenbanktest; die mitgelieferten Proben unter `tools/` sind nicht gelaufen. Im Spiel, mit vorhandenen Spielständen und beim Speichern von Lernergebnissen ungeprüft.

**Runner- und Worker-Patch ausgeliefert (31.12.2026, auf questoria.info, im Spiel ungeprüft):** Commit `dae691bb` (kompakte Läufer-Kamera als Standard, gefilterter Boden, Einsammeln folgt dem sichtbaren Spurwechsel, vorsichtigere Freistellung). Worker neu gestartet.

**Abend-Gesamtupdate ausgeliefert (31.12.2026, auf questoria.info, im Spiel ungeprüft):** Commit `396b7374` (gemeinsame Eingabe, Strategie-MOBA-Modus, Worker 1.1.4 mit Qwen3 und Piper). Worker läuft mit den drei neuen Stimmen; die acht fehlgeschlagenen Rapunzel-Sprachaufträge sind neu geöffnet, ihre Aufnahmen ungehört. Die Silbenprobe „Ra – pun – zel“ mit Thorsten wies die Spracherkennung ab. Den MOBA-Entwurf nicht ohne neue Freigabe veröffentlichen.

**Gesamtpaket ausgeliefert (30.12.2026, auf questoria.info, im Spiel ungeprüft):** 72 Commits bis `7c85e7bf`, unter anderem Strategie-Ausbau, versionierte Asset-Bibliothek, persönliche Aufgaben je Profil und Release und Worker 1.1.3. Migrationen 058 und 059 sind angewandt. Der Worker lief beim Ausrollen nicht; der nächste Start nutzt 1.1.3. Offen: die privaten Inhaltsupdates aus dem Paket (neun Kurzmissionen, zwölf Grafik-Updates) aktiviert Dot per MCP.

**Phase 8 lokal abgeschlossen (30.12.2026).** Abenteuer und Heldenmissionen behalten Satz, Ziehung und Teilwahl beim Fortsetzen. Alte Läufe bleiben bei Standardaufgaben. Typprüfung, Lint, Build und lokale Regelproben erfolgreich. Noch nicht ausgeliefert. Im Spiel bleiben Medien, Netzfehler und der Wechsel zwischen zwei Geräten ungeprüft.

**Phasen 11 und 12 lokal abgeschlossen (30.12.2026).** Lernstufen, Wiederholungen und Hilfen bleiben an den Missionslauf gebunden. Migration 060 auf einer Wegwerf-Datenbank mit MySQL 8.4, PHP- und Frontend-Lint, Build und die drei Stufenproben erfolgreich. Nicht ausgeliefert. Profilzugriff, Fortsetzen und Hilfen im Spiel bleiben ungeprüft.

**Phase 13 lokal abgeschlossen (31.12.2026).** Die Nutzerseite hat je Profil ein Lernstand-Blatt mit Stufe, letzten Antworten und Auswahl automatisch, leicht, mittel oder schwer; Betreiber-Routen lesen und setzen die Regel, Nichtbetreiber erhalten 404. Lint, Build und Proben gegen eine Wegwerf-Datenbank mit MySQL 8.4 erfolgreich. Nicht ausgeliefert. Tastatur und 390 px Breite im Browser ungeprüft.

**Phase 15 lokal abgeschlossen (31.12.2026).** Welt-Schalter `spoken_everything` mit Schema, Vollprüfung (`missing_voice`), Lautsprechern an Dialog, Frage, Antworten, Rückmeldungen, Wortkarten und Sortier-Elementen, bewusstem Startknopf, Autoplay, Audio-Retry mit Computerstimme und `audio_failed`. Lint und Build grün; laut Umplanung keine Probemission. Im Gerät ungeprüft.

**Aktiver Plan:** [Lernprofile](docs/planning/2026-12-28_lernprofile/README.md) Phase 14 Toolkit, Auslieferung und Planabschluss. Schwesterwelten Phase 15 ist lokal abgeschlossen; Beispiel- und Probewelten, Lexoria, Numeria und die sechs neuen Eventtypen entfallen.

**Nachtatelier, Kapitel 1 archiviert (30.12.2026):** [Plan](docs/archive/2026-12/2026-12-22_nachtatelier-kapitel-1/README.md) und [offene Follow-ups](docs/archive/2026-12/2026-12-22_nachtatelier-kapitel-1/README.md#follow-ups). Phase 6 ist seit 29.12.2026 fertig. Release `53a588fecc91d3a5df4da761e82fae1d` (privat) brachte Stimmen, Musik und Geräusche, ungehört übernommen; aktiv ist der Nachfolger `dcbe1bbe943e9ca9eb9aa7d01e8cf9e4` ([Report-Back](docs/archive/2026-12/2026-12-22_nachtatelier-kapitel-1/phase-6-klang.md#report-back)). Phase 7: veröffentlicht, Abnahme einschließlich Audio/Toolkit offen; Sascha spielt selbst auf Prod.

**Persönliche Aufgaben läuft** ([Plan](docs/planning/2026-12-22_persoenliche-aufgaben/README.md)): Phasen 2 bis 4 speichern Lernergebnisse, erfassen sie im Spiel und machen sie per MCP lesbar. Phase 5 macht Aufnahmen, Zahlenstrahl und Suchbild aus Datenpools speisbar. Phase 6 ergänzt Weltmedien und die kontenübergreifende Abholung von Bild- und Sprachaufträgen. [Phase 6a](docs/planning/2026-12-22_persoenliche-aufgaben/phase-6a-fremde-welten.md) erlaubt dem Betreiber, fremde Welten per MCP im Besitzkontext zu bearbeiten. Veröffentlichung und Rücksetzung sind lokal geprüft. Der M3-Gesamtlauf braucht in Phase 9 aktualisierte Beispielwelten. Durchlauf mit Worker im Spiel, Browser-Vorschau und externer OAuth-Lauf bleiben für die Auslieferung in Phase 10 offen. [Phase 7](docs/planning/2026-12-22_persoenliche-aufgaben/phase-7-aufgabensaetze.md) ergänzt die Prüfung, Aktivierung und Leserouten für persönliche Sätze. Migration 057 und Medienabschlüsse sind lokal mit Beispieldaten geprüft. [Phase 8](docs/planning/2026-12-22_persoenliche-aufgaben/phase-8-spielen.md) übernimmt die passende Version beim Missionsstart und behält sie beim Fortsetzen zusammen mit Ziehung und Zwischenstand.

**Ausplanen möglich:** Mit Romy ist das erste selbst angepasste 3D-Modell fertig, der Auslöser für die [gemeinsame Asset-Bibliothek](docs/planning/2026-12-23_asset-bibliothek.md).

**Laternenhof abgeschlossen (28.12.2026):** [Plan und offene Abnahmen](docs/archive/2026-12/2026-12-26_laternenhof/README.md#follow-ups). Aktiv auf questoria.info ist Release `4608e1187573f22a5f5fca2115b61814` (privat). Offen: vier Hof-Level ohne Belohnung für Trophäe 2 und 3, Prüfung am Gerät, Saschas Durchspielen.

Die fünf Entwicklungsaufträge vom 27.12. sind auf Saschas Wunsch ohne Gerätetest abgenommen; Mängel brauchen einen neuen Auftrag.

**Stadtausbau (27.12.2026, auf questoria.info, ungeprüft am Bildschirm):** Wohnhäuser ohne Obergrenze, kaufbare Viertel und Randstücke, Markthalle als neue Ruine ([ADR-059](docs/decisions/059-bauland-und-wachsende-stadt.md), Laternenhof-Release `eef32616740bf13853ed6e81d99fa77c`, privat). Offen: Kaufen geht erst, wenn Badegasse oder Turmviertel offen ist; die Markthalle nutzt das Ruinenbild des Badehauses und das Wollmarkt-Bild, eigene Grafik braucht einen Grafikauftrag; ihre Sprachaufnahme ist ungehört.

**Stadtgrafik (27.12.2026, auf questoria.info, am Gerät ungeprüft):** ruhiger Grasboden, Pflaster unter Wegen und Gebäuden, Kanal mit Ufermauer, Fisch, Boot, Seerosen und Enten ([ADR-060](docs/decisions/060-stadtboden-und-wasser.md), Laternenhof-Release `cc9016e33f2b36f5056ca118205fd229`, privat). Gesehen nur in einer Probeseite mit dem echten Zeichner, nicht in der angemeldeten App. Der ältere Entwurf `fe00a72cb193ec91c2ed9276598f3bc9` (Jump-&-Run Neufassung) hat eine veraltete Grundlage und muss vor dem Veröffentlichen neu aufgesetzt werden.

**Offene Abnahme Entwicklungssteuerung (seit 26.12.2026 auf questoria.info):** Durchlauf ab dem Planauftrag, Verbindungen am Folgetag, Auftragszentrale am Telefon. Liste unter [Follow-ups](docs/archive/2026-12/2026-12-25_entwicklungssteuerung/README.md#follow-ups).

**Offene Abnahme Spielausbau (seit 25.12.2026 auf questoria.info):** echte Geräte, Bildraten und hörbare Töne, Liste unter [Follow-ups](docs/archive/2026-12/2026-12-24_spielausbau/README.md#follow-ups). Fortschritt, Sternwertung der Gassen, Figurenjubel und Easter Eggs gehören auch zur [Abnahme des Nachtateliers](docs/archive/2026-12/2026-12-22_nachtatelier-kapitel-1/README.md#belohnungen-und-versteckte-szenen).

**Danach (Sascha, 25.12.2026):** Spielausbau, Entwicklungssteuerung und Nachtatelier hängen im Verwalter an derselben Umsetzung wie die abgeschlossene Nutzerverwaltung. Nach dem Nachtatelier folgen die [persönlichen Aufgaben](docs/planning/2026-12-22_persoenliche-aufgaben/README.md) (freigegeben), danach Lernprofile und angepasste Schwierigkeit (noch nicht ausgeplant) und direkt im Anschluss — soweit möglich parallel — die Schwesterwelten [Lexoria – Die Nacht der verlorenen Namen](docs/planning/2026-12-24_lexoria/README.md) und [Numeria – Die letzte Fahrt der Abendfähre](docs/planning/2026-12-24_numeria/README.md) (beide Konzepte festgehalten am 24.12.2026, Planung separat nach Abschluss der laufenden Umsetzung).

**Ausgeplant am 28.12.2026**, eine Umsetzung mit Start nach dem Nachtatelier: [persönliche Aufgaben](docs/planning/2026-12-22_persoenliche-aufgaben/README.md) (gegen den heutigen Stand abgeglichen), [Lernprofile](docs/planning/2026-12-28_lernprofile/README.md), [Schwesterwelten](docs/planning/2026-12-28_schwesterwelten/README.md) (je erstes Gebiet).

**Eine gemeinsame Stadt** ([Plan](docs/archive/2026-12/2026-12-28_gemeinsame-stadt/README.md), abgeschlossen am 29.12.2026): auf questoria.info. Aktiv sind Laternenhof-Release `d8effde14fdedbfb72d04f03ac777ad7` (Lichterkrone, Laubengang, Tuchhalle) und Nachtatelier-Release `dcbe1bbe943e9ca9eb9aa7d01e8cf9e4` (legendärer Flickenturm, Reihenhäuser, Stoffhalle). Am Gerät weitgehend ungeprüft.

**Grundlagen für den Ausbau:** Verbindlicher Entwurf: [artifacts](docs/archive/2026-12/2026-12-24_spielausbau/artifacts/README.md). Was aus dem Probestück gilt: [Urteil](docs/archive/2026-12/2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026). Archivierte Vorlage mit Feedback, Fotos und Befund zu gutem Spieldesign: [Oberfläche neu](docs/archive/2026-12/2026-12-22_oberflaeche-neu/FEEDBACK.md). Dazu gehört seit dem 24.12.2026 der Konzeptvorschlag [Heldensammeln als Team-RPG](docs/planning/2026-12-24_heldensammler/README.md) (nicht umgesetzt; Entwicklungsvorschlag auf Questoria).

**Abgeschlossene Umsetzungen:** [Questoria 2.0 – M0](docs/archive/2026-12/2026-12-14_questoria-2-m0/README.md) · [M1 – Private Welten per MCP erstellen und lokal spielen](docs/archive/2026-12/2026-12-16_questoria-2-m1/README.md) (auf questoria.info abgeschlossen 20.12.2026) · [M2 – Welten auf questoria.info veröffentlichen, teilen und gemeinsam erweitern](docs/archive/2026-12/2026-12-17_questoria-2-m2/README.md) (abgeschlossen 20.12.2026) · [M3 – Von der ersten Mission zur eigenen Basis](docs/archive/2026-12/2026-12-20_questoria-2-m3/README.md) (abgeschlossen 24.12.2026; Tablet, Ton und zwei Geräte ungeprüft, [offene Abnahme](docs/operations/m3.md#offene-abnahme)) · [Nutzerverwaltung, Spielkonzepte und Leitfäden](docs/archive/2026-12/2026-12-22_nutzerverwaltung/README.md) (abgeschlossen 24.12.2026; Kamera am Handy, ChatGPT und claude.ai ungeprüft) · [Probestück](docs/archive/2026-12/2026-12-22_probestueck/README.md) (24.12.2026, Urteil: ausbauen) · [Spielausbau](docs/archive/2026-12/2026-12-24_spielausbau/README.md) (25.12.2026, auf questoria.info; echte Geräte ungeprüft) · [Entwicklungssteuerung](docs/archive/2026-12/2026-12-25_entwicklungssteuerung/README.md) (26.12.2026, auf questoria.info; drei Abnahmen offen)

**Stand:** Babylon.js auf WebGL2 ist verbindlich gewählt ([ADR-032](docs/decisions/032-renderer-licht-und-25d.md)). M2 ist auf questoria.info ausgeliefert und per Skript abgenommen: Medien, Aufträge über den Desktop-Worker, Vorschau, Veröffentlichen und Rückrollen, Teilen und Community, Beiträge, Melden und Sperren, Gebäudegenerator. Sascha hat entschieden, ohne den Slice aus einem Chat-Client abzuschließen. Die offenen Punkte stehen unter „Follow-ups“ in der archivierten M2-README (Slice aus claude.ai mit Browser-Spiel, ChatGPT-Station 3, Codex CLI, CLI `export`/`preview-import`, Quoten an der Grenze, Browser-Belege).

**Offen aus M0:** Tablet und freies Spiel blieben ungemessen. [Weitere offene Punkte](docs/archive/2026-12/2026-12-14_questoria-2-m0/README.md#follow-ups).

**Server (25.12.2026):** Sichtbar ist nur der Laternenhof (privat, Konto aalphones). „Probestück Altstadt“ ist zurückgezogen, drei nie veröffentlichte Entwürfe liegen noch da. Das Probekonto mit seiner zurückgezogenen Laternenhof-Kopie löscht Sascha nach der Abnahme.

---

## Offene Abnahme: Karten-Überarbeitung (archiviert 13.11.2026, ungeprüft)

[docs/archive/2026-11/2026-08-31_karten-ueberarbeitung/](docs/archive/2026-11/2026-08-31_karten-ueberarbeitung/README.md) — acht Phasen, alle umgesetzt und committet (Phase 8: `371096a`). Am Bildschirm abgenommen sind nur die Kartenbilder (Phase 6) und das Zoom-Verhalten der Kartenpunkte.

🔴 **Plan-Ende-Smoke steht aus** — Checkliste in der archivierten README. Kurzfassung:

- Etappen- und Ortskarte: Nebel, Herauszoomen, Marker-Zustände, Minikarte, Legende, weicher Weltrand (Phase 7)
- Planetenkarte (Phase 8): endloses Ziehen mit Schwung, Pinch/Rad, Heimat-Knopf, Fragezeichen-Welten, Sichtabgleich gegen den Klickdummy `entwuerfe/galaxie-karte-klickdummy.html`, Tablet-Leistung, Tastatur (Weltenliste), Bewegung reduzieren

🟡 **Aufräumen nach Phase 8** (Details in der archivierten README unter „Follow-ups"): `hub_map` und `installed_themes[].tile_id/x/y/size` in `main_hub.json`, `features/main-hub/theme-card/`, `ContentService.hubAssetUrl` — nichts davon wird noch gelesen. Außerdem ein Prüfpunkt, ob das Canvas `color-mix()`-Farben in allen Zielbrowsern auflöst (Report-Back Phase 8).

🟡 **Randbefunde Vertania:** abgedunkelter Rand bei `map_vertania_wald.webp`, unklares graues Objekt unten bei `map_vertania_city.webp`.

---

## Offene Abnahme: Kartenplan (archiviert 27.08.2026, ungeprüft)

[docs/archive/2026-08/2026-08-20_vollbild-karten-mit-pan-zoom/](docs/archive/2026-08/2026-08-20_vollbild-karten-mit-pan-zoom/README.md)
— acht Phasen, alle umgesetzt und committet, **nichts davon am Bildschirm
abgenommen.** Sascha sammelt die Korrekturen und macht sie gebündelt in einer
eigenen Session.

🔴 **Die vollständige Liste steht unter „Follow-ups" in der archivierten
README** — dort und in den Report-Backs der Phasen 3, 4, 5 und 8, nicht hier
noch einmal. Kurzfassung, was zu prüfen ist:

- Ziehen und Zoomen, die Kachel-Freischaltung, der Spielstand-Schreibkreis beim
  Kartenöffnen, der animierte Auto-Fokus, `prefers-reduced-motion`
- die neue `pokemon`-Welt insgesamt (Prüf-Checkliste in phase-5)
- der Vorlese-Knopf in einer Aufgabe und der gesprochene Fortsetzen-Dialog
- sieben Aufnahmen anhören (Liste in phase-8) — Prüfstein sind die Eigennamen

🔴 **`deploy.cmd content` ist bewusst nie gelaufen.** `pokemon` ist strukturell,
bildlich und tonlich vollständig; die Sperre kann fallen, sobald der Smoke
einmal durch ist.

🟡 **Offene Entscheidung:** Der Fortsetzen-Dialog spricht, hat aber keinen
Wiederhol-Knopf — ein Kind, das die Frage überhört, kann sie nicht noch einmal
hören. Ein `qst-read-aloud-button` wäre eine Zeile im Template.

🟡 **Bildmaschine:** Der Karten-Ablauf ist am 26.08.2026 zweimal grundlegend
umgebaut und am 07.09.2026 an sechs echten Kacheln erfolgreich durchlaufen
worden (Karten-Überarbeitung, Phase 6). Verbindlich und vollständig ist
[`image-prompts/MAPS.md`](data/_authoring/image-prompts/MAPS.md) →
„Hochskalieren — der Detailgrad hängt an drei Reglern". Das Wichtigste in einem
Satz: der gespeicherte Ablauf `Upscale Map` trägt nicht, die Regler erreichen den
Auftrag über comfy-cli gar nicht, und die Stilwörter im Prompt schlagen alles
andere — der `art_style` der Welt gehört wörtlich hinein. Für den ersten Schritt
der Kette (Remacri ×4) gibt es jetzt ein Werkzeug,
`data/_authoring/image-tools/remacri_upscale.py` — vorher musste das von Hand
über vier Comfy-Knoten gebaut werden. Die Zaun-Falle aus dem
Retaining-Wall-Fall vom 26.08.2026 ist nicht auf Ufer beschränkt: sie kann an
jeder beschriebenen Grenzlinie (auch Grundstücksgrenzen) wieder auftreten, und
die positive Umformulierung schlägt nicht garantiert an — bei der
Alabastia-Kachel vom 07.09.2026 blieb sie auch im zweiten Anlauf bestehen.

🟡 **Karten-Leinwände** liegen unter `data/_authoring/map-canvases/` und sind
gitignored — eine 8192er Leinwand gehört nicht in die Repo-Historie. Preis: nur
lokal, kein Drive-Backup.

---

## Zuletzt fertig: Pokéball werfen (archiviert 21.08.2026)

[docs/archive/2026-08/2026-08-19_pokeball-fangen/](docs/archive/2026-08/2026-08-19_pokeball-fangen/README.md) — drei Phasen. Das Event steht als letztes in `ep_route_1_wiese.json` (Ziele Pikachu/Rattfratz, `speed: normal`).

Die geplante Mechanik hat am Bildschirm nicht getragen und wurde am 21.08.2026 ersetzt — Begründung und Lehre stehen im Nachtrag der archivierten README. Kurzfassung des Endstands:
- **Wisch-Wurf** nach dem Vorbild von Pokémon GO: Ball anfassen, wegwischen; Richtung und Schwung bestimmen Ziel und Weite. Der beschriftete Knopf bleibt der Tastaturweg mit Zielhilfe.
- **Das Pokémon steht** auf einem von drei Plätzen und springt alle paar Sekunden zufällig auf einen anderen (Let's Go). `speed` steuert die Standzeit, nicht die Laufgeschwindigkeit, und trägt einen Zufallsanteil.
- **Die Ansage** liegt oben rechts über der Bühne, hat einen Kasten unter sich und blendet nach sieben Sekunden aus. Sie ist mit Orpheus vertont (Stimme Sophie über den Besetzungseintrag `erzaehler`) — dafür sammelt `voice-tools/` jetzt auch Ansagetexte von Spiel-Events ein, neues Content-Feld `intro_audio_path`.
- **Ein Kurvenball wurde gebaut und wieder entfernt** — zu fummelig fürs Lesealter.
- **Aufgabenkarten sitzen mittig** auf der Bühne statt am unteren Rand; das Fangspiel ist davon ausgenommen und streckt sich über die volle Höhe.

🔴 **Abnahme steht komplett aus** — nichts davon ist am Bildschirm bestätigt:
- Eine Runde spielen: Treffer, Fehlwurf, garantierter fünfter Fang, Weiterlauf zur Ergebnisseite. Mit Finger, Maus und Tastatur.
- **Die Aufnahme anhören** (`erzaehler_ep_route_1_wiese_001.mp3`) — deutsche Modelle raten bei Eigennamen, „Pokémon" ist der Prüfstein. Klingt es falsch: Wort lautschriftlich in den `intro`-Text und einmal mit `--force` durchlaufen.
- Mit eingeschalteter Bewegungsreduktion einmal werfen und schauen, ob der Name nach gut drei Sekunden erscheint.
- Alle sechs Aufgabenarten ansehen, ob das Zentrieren keine hohe Karte oben anstößt.
- Runde auf dem Gerät des Kindes, dann `deploy.cmd content` und Runde auf dem Server.
- Offen geblieben: die Entscheidung, ob weitere Episoden ein Fangspiel bekommen, und der Haken im Spielmechaniken-Katalog.

**Nachbar-Bug gefunden und gefixt (21.08.2026, `a63c052`):** Das Erfolgs-Overlay aus `fcf36c0` lag bei **jeder** der sechs Aufgabenarten von Anfang an über der Karte (abgedunkelter Scrim, leeres Panel), nicht erst nach einem Treffer — `&__feedback:empty` prüfte den falschen Knoten, alle sechs Aufgaben-Typen projizieren ihren Feedback-Container immer, nur dessen Inhalt ist bedingt. Mit `:has()` gefixt, Build + Lint grün, gepusht. Betrifft auch die neue `word_match`-Anzeige aus dem Screenshot — sollte jetzt wieder normal spielbar sein.

**Für die Bildmaschine gemerkt (korrigiert 26.08.2026):** Die richtige Instanz ist die Comfy-Desktop-Installation unter `F:\Comfy-Desktop\` — die Pfade in den Skills `krea2-bilder`/`flux2-bilder` stimmen also. Ein- und Ausgabe liegen gemeinsam unter `F:\Comfy-Desktop\ComfyUI-Shared\input\` bzw. `...\output\`, Referenzbilder für FLUX.2 gehören ins `input\`. Der frühere Hinweis auf `B:\ComfyUI_windows_portable\` war falsch; das Laufwerk existiert auf dieser Maschine nicht.

**Gespeicherte Workflows** (`user/default/workflows/`): `Krea2 Txt2Img`, `Flux2 Txt2Img`, `Flux Edit`, `SeedVR2`, `Upscale`, `Upscale Map`. Der Aufruf über den `comfy`-MCP-Server zeigt per Voreinstellung auf einen **anderen** Ordner (`F:\Comfy-Desktop\ComfyUI-Installs\...`) — die Workflows der laufenden Instanz holt man über `http://127.0.0.1:8188/api/userdata?dir=workflows`, nicht aus dem Dateisystem.

**Smoke-Test der Pokémon-Welt (20.08.2026) hat vier Anzeigefehler gefunden — alle noch am selben Tag behoben, gepusht:**
- `image_search` (`anlaut_b_suche`, `anlaut_m_suche`, `wald_suche`): akzeptierte nur eine fest verdrahtete Teilmenge der im Bild passenden Objekte — ein Kind, das zurecht auf ein drittes, ebenfalls richtiges Objekt tippte, bekam „Da ist nichts". Neues Content-Feld `find_count` behebt das (jedes passende Objekt zählt); die drei betroffenen JSON-Dateien und `JSON_SCHEMA_REFERENCE.md` sind nachgezogen. Damit ist auch die alte Nachbestell-Liste aus dem Phase-4-Report-Back hinfällig — es gibt keine Arenaleiter-Lücke mehr, weil jetzt immer alle bekannten Objekte als Ziel zählen.
- `number_line`: Feldbreite hing an der Bildschirmhöhe statt an der verfügbaren Breite, dadurch waagerechter Bildlauf bei 0–20. Felder schrumpfen jetzt auf die verfügbare Breite.
- Ziehen mit der Maus zeigte ein Verboten-Symbol (nativer Bild-Drag des Browsers kollidierte mit dem eigenen Pointer-Drag) — per Finger hat es laut Sascha schon vorher funktioniert. `draggable="false"` auf allen Bildern behoben.
- Aufgaben-Karten, die nicht in die Bühnenfläche passten, waren oben abgeschnitten (Titel-Tag + Überschriftsanfang unsichtbar) — das `safe` in der Ausrichtung der Bühne löst das strukturell für alle Kartentypen, nicht nur den betroffenen Einzelfall. (Die Ausrichtung selbst steht seit 21.08.2026 auf mittig statt unten.)

🟡 **Weiterhin offen, nicht angefasst:** Der Zahlenstrahl hat keine Bild-Beschriftungen für ein Kind, das noch keine Ziffern liest (`label_every` selbst ist Absicht — steuert die Schwierigkeit, keine Anzeige-Macke, siehe `JSON_SCHEMA_REFERENCE.md` § 5.7).

## Was zuletzt fertig wurde

**Curriculum & Variation ist abgeschlossen und archiviert (20.08.2026):** [docs/archive/2026-08/2026-08-19_curriculum-und-variation/](docs/archive/2026-08/2026-08-19_curriculum-und-variation/README.md). Vier Phasen: ein gemeinsamer Variations-Würfel (`pool`/`generated`), ein Welt-Bauprompt vom Lernziel her, zwei neue Mathe-Aufgabentypen (`sorting`, `number_line`), und acht von zehn Aufgaben der Pokémon-Welt jetzt mit echter Pool-Variation. Phase 4 betraf nur `data/themes/` (außerhalb Git), kein Commit dafür nötig — die im Report-Back dieser Phase genannte Nachbestell-Liste ist inzwischen durch den `find_count`-Fix unten hinfällig, das Report-Back selbst ist nicht mehr nachgezogen (archiviert, kein Schreibzugriff im Alltagsfluss).

🟡 **Plan-Ende-Smoke noch offen (User):** dieselbe Episode der Pokémon-Welt zweimal spielen und die Pool-Abwechslung mit eigenen Augen sehen — finale Abnahmekriterien in der archivierten README.

**Die erste echte Welt ist abgeschlossen und archiviert (20.08.2026):** [docs/archive/2026-08/2026-08-18_erste-echte-welt/](docs/archive/2026-08/2026-08-18_erste-echte-welt/README.md). Pokémon — Die Buchstaben-Route, drei Orte, drei Lernstufen, 52 Bilder, 16 vertonte Dialogzeilen, am Bildschirm abgenommen, auf `questoria.info` deployt, auf dem Gerät des Kindes durchgeklickt.

💡 **Was der Härtetest ergeben hat:** Das Content-Schema trägt echten Content ohne Änderung — aber vier Lücken kamen erst durch das Spielen heraus, nicht durch das Bauen. Zwei Engine-Bugs (Vertonung spielte wegen eines doppelten Pfads nie ab; die Etappenkarte zeigte ein leeres Raster statt ihres Kartenbilds), eine Schema-Zusage, die kein Code einlöste, und eine Sprite-Vorgabe, die Arbeit ohne Gegenwert verlangte. Keiner davon wäre einem Build oder Lint aufgefallen.

**Davor abgeschlossen:** [UI-Umbau auf Vollbild](docs/archive/2026-08/2026-08-19_ui-umbau-vollbild/README.md) (19.08.2026, fünf Phasen) und [Wort-Bild-Paare](docs/archive/2026-08/2026-08-18_wort-bild-paare.md) als eigener Eventtyp.

## Offene Punkte aus abgeschlossenen Plänen

Stehen dort jeweils unter „Follow-ups", hier nur als Merkposten:

- 🟡 **Der Server-Vorfall vom 19.08.2026 ist nicht aufgeklärt** (30–40 s pro API-Aufruf, Verzögerung vor PHP, am 20.08. von selbst weg). Diagnose-Zeilen liegen in `api-bridge/diag.php` bereit.
- Aus dem UI-Umbau: das letzte `vh` statt `dvh` in `--size-answer-image`, das zu klein gewordene Größenbudget des Builds. (Der Bühnen-Kontrakt ohne automatischen Wächter ist am 20.08.2026 behoben — `align-content: safe end` in `episode.scss`.)
- Aus Meilenstein 4: die Smoke-Checkliste der [archivierten README](docs/archive/2026-08/2026-08-17_nutzerverwaltung-und-spielstand/README.md) ist noch nicht abgearbeitet — sieben Punkte, die drei ersten mit 🔴.

## Danach

Alle gesammelten Spielideen mit Stand und Bewertung: [docs/knowledge/spielmechaniken-katalog.md](docs/knowledge/spielmechaniken-katalog.md) — Ideenspeicher, kein Fahrplan.

## Merkposten zur Maschine

- **PHP/Composer** liegen unter `C:\Users\sasch\develop\.tools\` (`php.cmd`/`composer.cmd`), nicht im Suchpfad. Für den PHP-Linter müssen die Entwicklungs-Abhängigkeiten installiert sein (`composer install` ohne `--no-dev`).
- **Ad-hoc-Testserver nie auf Port 8000 oder 4200** — Sascha nutzt beide selbst parallel (`backend\serve.cmd` / `npm start`).
- **Python** gibt es nur in den Werkzeug-Umgebungen: `data/_authoring/image-tools/.venv/Scripts/python.exe` für Bilder, `data/_authoring/voice-tools/.venv-orpheus/Scripts/python.exe` für Vertonung. Ein blankes `python` liegt nicht im Suchpfad. Beim Vertonen `PYTHONIOENCODING=utf-8` davorsetzen, sonst bricht die Ausgabe am ersten Umlaut ab. **ImageMagick ist nicht installiert** — das `convert` im Suchpfad ist das Windows-Dateisystem-Werkzeug und richtet bei falschem Aufruf Schaden an.
- **Bilderzeugung** läuft ferngesteuert über den MCP-Server `comfy` (Comfy Desktop muss laufen). Bedienung, Werte und alle bekannten Fallen: [data/_authoring/image-prompts/GENERATING.md](data/_authoring/image-prompts/GENERATING.md). Handwerk pro Modell: Skills `krea2-bilder` und `flux2-bilder`, Vertonung: Skill `vertonung`.
