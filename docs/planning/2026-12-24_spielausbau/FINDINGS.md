# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [x] → Phase 2: Das Weltkleid hängt an `data['world']` der tiefsten aktiven Route (`A/services/world-look.service.ts`). Seiten ohne diesen Resolver, also Galaxie und Konto, bekommen von selbst den neutralen Rahmen.
- [x] → Phase 3: `ui/game-menu/` hat noch keinen Eintrag „Sammlung“, weil es die Route nicht gibt. Mit der Route in den Wegen des Menüs ergänzen, nur wenn die Welt Karten hat.
- [x] → Phase 3: Der Konfliktdialog des Speicherstands öffnet auch aus dem neuen Menü, trägt aber noch die Farben der alten Oberfläche (`ui/hud/save-status/`). Beim Umzug der Kopfleiste mitnehmen.
- [x] → Phase 3: Hochkant liegen Hauptknopf und Nebenweg unter dem Zettel. Zettel dort 6rem über den unteren Rand setzen, sonst verdeckt er den Hauptknopf.
- [x] → Phase 4: `ui/game-menu/` hat den Eingang `isPause` für Aufgaben und Klettern. Er wechselt bisher nur Symbol und Beschriftung des Knopfs auf „Pause“, die Wege „Weiterspielen“ und „Zur Karte“ kommen mit dieser Phase dazu.
- [ ] → Phase 15: Der Schalter „Musik“ fehlt im Menü, er gehört zwischen „Ton“ und „Vorlesen“.
- [ ] → Phase 16: `look` steht in Schema, Katalog und Referenz. Im Baukasten für Autoren fehlt noch eine Hilfe, wie man passende Farben findet.
- [x] → Phase 3: Galaxie und Kontoseiten haben `ui/hud/` nicht mehr, die Welt-Screens noch. `ui/map-panel/` nutzen nur noch Etappen- und Ortskarte.
- [x] → Phase 3: Dialoge dunkeln jetzt mit `--color-backdrop` ab. `map`, `timeline`, `base`, `episode/resume-prompt`, `map-canvas` und `save-status` mischen noch selbst, beim Umbau mit umstellen.
- [x] → Phase 7: `nextWorldStep` liefert Karte und Ergebnis denselben nächsten Zug. Sobald „Flicken“ im Atelier spielbar ist, diese Entscheidung dort ergänzen und mit fehlendem Material prüfen.
- [ ] → Phase 17: Die Weltbildschirme liefen im lokalen Edge gegen nachgebildete API-Antworten. Die Bedienung auf einem echten Touch-Gerät und der Spielstand-Abgleich gegen das ausgelieferte Backend stehen aus.
- [x] → Phase 5: Die Pause (`ui/game-menu/game-menu.ts`, `isPause`) zeigt nur „Weiterspielen“ und „Zur Karte“. „Hilf mir rüber“ kommt dort als dritter Weg dazu. Eine Bühne über die ganze Fläche bekommt am Wirt die Klasse `episode-stage-fill`.
- [x] → Phase 6: Das Klettern zeichnet `platformer-renderer.ts` mit einfachen Formen, `effects.ts` und `item-art.ts` liegen schon in `features/events/platformer/`. `lines` und `look` sind in Schema, Prüfung und Vertonung vorhanden, die Komponente zeigt sie noch nicht. Danach die Sätze „werden noch nicht angezeigt“ in `JSON_SCHEMA_REFERENCE.md` 5.10 streichen.
- [x] → Phase 7: `u`, `a`, `b`, `l`, `L` nimmt die Formprüfung an, die Kräfte dazu gibt es noch nicht. Den Hinweis dazu in `JSON_SCHEMA_REFERENCE.md` 5.10 mit den Kräften ersetzen.
- [x] → Phase 8: `B/Authoring/LevelRules.php` gibt es schon, mit der Formprüfung für Zeilen, Zeichen und Tore. Der Umzug entfällt, die Erreichbarkeit kommt dort dazu. Die Zeichen stehen doppelt in `level.ts` und `gates.ts`.
- [ ] → Phase 17: Klettern auf einem echten Touch-Gerät spielen, dabei Laufen und Springen mit zwei Fingern. Level mit fünf Toren auch hochkant in der Entwurfsvorschau.
- [ ] → Phase 17: `tools/m3/run.sh` lässt je Lauf rund 230 Probedateien unter `backend/storage/packages/` und `releases/` liegen, beide sind nicht von Git ausgenommen. Vor dem Stagen entfernen.
- [x] → Phase 7: Schirm, Laterne und dunkle Stellen sind schon gezeichnet (`figure-art.ts`, `darkness.ts`). Es fehlt nur `skills` aus `EventContext` beim Start in `platformer-game.ts`. Dunkel ist es rund um `l` und `L`, ohne Laterne im Level also auch dort, wo man sie noch nicht hat.
- [x] → Phase 7: Das Atelier des Probestücks (Raum, Nahansicht mit Nadelspur) steht als Vorlage in der Git-Geschichte: `git show dedd418:frontend/src/app/features/probe/atelier/atelier.ts`.
- [x] → Phase 8: Unter `tools/platformer/levels/` liegen schon `roofs`, `tower` und `yard` als JSON mit `rows`, `houses` und bei `tower` `climbColumns`. Sie haben mehrere Türen und taugen nicht als Content. `rules.cjs` liest genau diese drei, die acht neuen Prüflevel brauchen einen eigenen Eintrag. Für das Nachtatelier „Dächer“ auf eine Tür kürzen.
- [ ] → Phase 15: Geräusche und Laufmusik des Probestücks sind mit ihm gelöscht (`probe-sounds.ts`, `probe-music.ts` in Commit `dedd418`). Klettern ist bis auf vorgelesene Zeilen stumm.
- [ ] → Phase 16: Maße und Prompts für Figur, Fassade, Ebenen und Kacheln stehen in `ASSET_REQUIREMENTS.md`, Abschnitt 11. Das Figurenrezept in `SPRITES.md` baut darauf auf.
- [ ] → Phase 17: Leistung mit voller Ausstattung auf Saschas Telefon messen, bisher nur gedrosselt am Rechner.
- [x] → Phase 8: Der Nachweis zählt alle Fundsachen eines Kletterlevels (`ClimbRules::guaranteed`), auch unerreichbare. Mit der Erreichbarkeit nur noch zählen, was die Figur mit den Kräften der Mission holen kann. Welche das sind, folgt aus `item_owned` in der Bedingung der Mission.
- [x] → Phase 9: `building.opens` gibt es schon, `building.category` noch nicht. Der Eingang zum Atelier hängt allein an `opens`.
- [ ] → Phase 11: Die alte Basis zeigt „Ins Atelier“ im nächsten Ziel und am Gebäude mit `opens`. Beide Wege in die gemalte Stadt übernehmen (`atelierLink` und `needsAtelier` in `features/base/base.ts`).
- [ ] → Phase 12: Schirm und Laterne halten für immer. `power_seconds` kann deshalb nur Nadelmagnet, Flitzeschuhe und Riesenknopf verlängern, der Beispielhinweis „Schirm hält länger“ passt nicht dazu.
- [ ] → Phase 15: Flicken ist noch stumm, ein Geräusch zur Naht fehlt.
- [ ] → Phase 16: Das Vertonungswerkzeug (`voice_lines.py`) sammelt `description_audio_path` der Dinge nicht ein.
- [ ] → Phase 17: Das Atelier gegen das ausgelieferte Backend und auf einem echten Touch-Gerät prüfen, bisher nur lokal gegen nachgebildete API-Antworten.
- [x] → Phase 10: `EconomyCatalog.php` (Zeile 77) und `ProgressionValidator.php` (`plans`, Zeile 71) kennen je Gebäude nur einen Bauplan, der Browser einen je Gebäude und Stufe. Regel im Browser: Der Plan der Stufe 1 gilt für jeden Ausbau mit. Ein Plan nur für Stufe 2 sperrt auf dem Server heute noch den Bau.
- [x] → Phase 10: Die Vollprüfung prüft an den Stadtfeldern nur die Form. Es fehlen Verweise und Medienrollen für `ground_asset_id`, `road_asset_id`, `music_asset_id`, `ruin_sprite_asset_id` und `description_audio_path`, ihre Aufnahme in das Release und die Vorgaben in `ASSET_REQUIREMENTS.md`.
- [x] → Phase 10: Der Nachweis kennt `restore`, Auftrag und Ideenkauf noch nicht. Beim Rechnen gilt [ADR-052](../../decisions/052-stadtregeln.md): Bewohner und Freude zählen alle stehenden Gebäude, der Bonus gilt nur für Aufträge, Wahrzeichen ohne Kosten stehen mit ihrem Viertel da.
- [x] → Phase 10: `needs_road` in einer Welt ohne `city` wirkt nicht. Einen Hinweis für Autoren ausgeben. Danach die Einschränkungen im Absatz „Abreißen“ der Referenz und im Weltbauprompt streichen.
- [ ] → Phase 11: Für Straßen, Aufträge, Abriss, Wahrzeichen und Ideen hat `feedbackText` in `base-view.rules.ts` noch keine Rückmeldung. Absagegründe haben schon Texte. Fragen zur Stadt beantwortet `city.rules.ts`, die Ansicht rechnet nichts selbst.
- [ ] → Phase 12: `perks` kommen im Browser an, wirken aber noch nicht. Beim Einbau den Satz „Im Spiel wirken sie noch nicht“ in der Referenz streichen.
