# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [x] → Phase 2: Das Weltkleid hängt an `data['world']` der tiefsten aktiven Route (`A/services/world-look.service.ts`). Seiten ohne diesen Resolver, also Galaxie und Konto, bekommen von selbst den neutralen Rahmen.
- [ ] → Phase 3: `ui/game-menu/` hat noch keinen Eintrag „Sammlung“, weil es die Route nicht gibt. Mit der Route in den Wegen des Menüs ergänzen, nur wenn die Welt Karten hat.
- [ ] → Phase 3: Der Konfliktdialog des Speicherstands öffnet auch aus dem neuen Menü, trägt aber noch die Farben der alten Oberfläche (`ui/hud/save-status/`). Beim Umzug der Kopfleiste mitnehmen.
- [ ] → Phase 3: Hochkant liegen Hauptknopf und Nebenweg unter dem Zettel. Zettel dort 6rem über den unteren Rand setzen, sonst verdeckt er den Hauptknopf.
- [ ] → Phase 4: `ui/game-menu/` hat den Eingang `isPause` für Aufgaben und Klettern. Er wechselt bisher nur Symbol und Beschriftung des Knopfs auf „Pause“, die Wege „Weiterspielen“ und „Zur Karte“ kommen mit dieser Phase dazu.
- [ ] → Phase 15: Der Schalter „Musik“ fehlt im Menü, er gehört zwischen „Ton“ und „Vorlesen“.
- [ ] → Phase 16: `look` steht in Schema, Katalog und Referenz. Im Baukasten für Autoren fehlt noch eine Hilfe, wie man passende Farben findet.
- [ ] → Phase 3: Galaxie und Kontoseiten haben `ui/hud/` nicht mehr, die Welt-Screens noch. `ui/map-panel/` nutzen nur noch Etappen- und Ortskarte.
- [ ] → Phase 3: Dialoge dunkeln jetzt mit `--color-backdrop` ab. `map`, `timeline`, `base`, `episode/resume-prompt`, `map-canvas` und `save-status` mischen noch selbst, beim Umbau mit umstellen.
