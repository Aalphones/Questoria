# Code Map — Questoria

Feature → Ordner, grob gehalten (kein Zeilen-Tracking — das veraltet sofort
und lügt dann). Ziel: „wo ist Feature X" wird ein Read statt N Greps.

## Spielstände

`frontend/src/app/models/economy.types.ts` beschreibt die Basisregeln. `services/economy.rules.ts` prüft Raster, HQ, Voraussetzungen und Kosten. `services/production.rules.ts` rechnet Zeit und Lager ab, auch vor einem Rezeptwechsel. `services/reward.rules.ts` berücksichtigt reservierten Platz bei Missionsvergaben ([ADR-036](decisions/036-basis-und-produktion.md)).

`services/city.rules.ts` beantwortet alle Fragen zur Stadt ohne etwas zu ändern: Viertel, Wasser, Straßen, Anschluss, Bewohner, Freude und ob ein Zug erlaubt ist. `services/city-moves.rules.ts` führt die Züge aus (Straßen, Abreißen, Wahrzeichen, Aufträge, Ideen). Fertige Aufträge holt `production.rules.ts` ab. Auf dem Server prüft `backend/src/Authoring/CityRules.php` den Stadtplan, `CityGrid.php` rechnet die Flächen, und `ProgressionValidator.php` spielt den Pflichtweg durch, `MissionYield.php` nennt ihm den Ertrag eines Abschlusses. Beide Seiten nur gemeinsam ändern, danach `tools/city/check-cases.php` und `probe.cjs` laufen lassen ([ADR-052](decisions/052-stadtregeln.md)).

`services/city-share.rules.ts` verbindet die Welten eines Profils zu einer Stadt: Zusammenfassung einer Welt für die anderen, Nachbarschaft, Ursprung und Umzug bei Überschneidungen, Gebäude ohne Platz. `services/save-journal.ts` legt die Nachbarschaft in die Regeln jedes Zugs ([ADR-065](decisions/065-eine-stadt-aus-weltstaenden.md)).

`services/progression.rules.ts` wertet Zugänge von Basiswelten aus (Bedingung, Kartenvorgänger, dauerhaft erreichte Gebiete und Missionen), nennt die fehlende Mission oder Gebäudestufe und bucht Übergänge für Altprofile. `reduce` in `world-actions.ts` sichert neu erfüllte Zugänge mit jedem Zug. `routing/world-config.resolver.ts` prüft Gebiet und Mission vor dem Besuch und leitet gesperrte Direktlinks um. `ContentService.openWorld` entscheidet über einen Releasewechsel, `keepsEconomy` in `catalog.rules.ts` über die Verträglichkeit der Wirtschaftskataloge ([ADR-041](decisions/041-erreichbarkeit-und-community-vertrag.md)).

`frontend/src/app/models/{savegame,world-progress}.types.ts` definiert Zustand und Weltfortschritt. `services/savegame-codec.ts` liest v2 bis v5, schreibt v5 und begrenzt die Schreibgröße. `services/world-actions.ts` enthält alle Änderungen als Aktionen (`reduce`, `replay`, `WorldActions.dispatch`), `services/save-journal.ts` das IndexedDB-Journal, `services/save-reconcile.ts` den Abgleich mit dem Serverstand als reine Funktionen, `services/save-sync.service.ts` Versand und Zurücksetzen. `services/savegame.service.ts` lädt und zeigt die Stände, `services/legacy-save-import.ts` übernimmt alte Sitzungspuffer. `ui/save-status/` zeigt Speicherort und Konflikte. Unter `backend/src/` prüfen `Controllers/SavegameController.php` und `Validators/SavegameValidator.php` den Zugriff und das Format. `Repositories/SavegameRepository.php` schützt Revision und Version in `savegames_v2` ([ADR-034](decisions/034-spielstand-und-konflikte.md)).

## Namensschema (Layer-übergreifend)

Ein Feature heißt in jedem Layer gleich (snake_case im Content, kebab-case
im Frontend-Ordnernamen, PascalCase in PHP-Klassen):

| Layer | Muster | Beispiel |
|---|---|---|
| Angular Feature | `frontend/src/app/features/<feature>/` | `features/main-hub/`, `features/map/` |
| Event-Komponente | `frontend/src/app/features/events/<type>/` | `features/events/multiple-choice/` für `type: "multiple_choice"` |
| Angular Service | `frontend/src/app/services/<name>.service.ts` | `services/game-state.service.ts` |
| Angular Shared UI | `frontend/src/app/ui/<name>/` | `ui/speech-bubble/` |
| PHP Controller | `backend/src/Controllers/<Name>Controller.php` | `Controllers/SavegameController.php` |
| PHP Service | `backend/src/Services/<Name>Service.php` | `Services/ContentService.php` |
| PHP Repository | `backend/src/Repositories/<Name>Repository.php` | `Repositories/ProfileRepository.php` |
| Content-Welt | `backend/storage/packages/`, `backend/storage/releases/` | Geprüfte Pakete und unveränderliche Releases außerhalb des Webroots |
| Versionierte Content-Schemata | `data/_authoring/schemas/` | JSON Schema, zusammenhängende Beispiele und Referenzregeln für den MCP-Katalog in `backend/src/Mcp/` |
| Isolierte Miniwelt für M0 | `tools/m0/fixtures/` | Eigene Content-Wurzel mit Hub, Karte und Formenepisode für lokale Karten- und Spielstandprüfungen |
| 3D-Spielprobe für M0 | `tools/m0/scene/` | Isolierter Wegwerf-Prototyp außerhalb des Spielbuilds. Enthält das Szenen-Fixture „Kanalhof“ mit Blender-Bau (`fixture/` → `public/fixture/`), gemeinsamen Spielkern und Messprogramm (`src/core/`), Babylon- und Three-Adapter, Messanleitung (`MESSEN.md`) sowie Rohdaten, Bilder und Auswertung (`results/`, `scripts/summarize.mjs`). Die spätere Spiel-Integration übernimmt die Renderer-Entscheidung aus ADR-032. |

## Frontend (`frontend/src/app/`)

| Feature | Ordner | Zweck |
|---|---|---|
| App-Hülle (Bühne) | `app.html`, `app.scss` | Das `<main class="stage">` um den `<router-outlet />`: die einzige Stelle der App, die eine Bildschirmhöhe kennt (`--size-stage-block`, `100dvh`). Die Seite selbst rollt nie; jeder Screen erbt die Höhe mit `100%` und teilt sie selbst in Kopfleiste + Spielfläche ([ADR-017](decisions/017-vollbild-doktrin.md)). **Falle:** Angular hängt den Screen als Geschwister **nach** dem `<router-outlet>` ein — das Outlet-Element bleibt im DOM und wäre sonst selbst ein Grid-Element, deshalb `display: none` darauf |
| Main-Hub | `features/main-hub/`, `ui/world-field/` | Galaxie: Weltinseln auf festem Platz `galaxy_slot` über die ganze Fläche (`ui/world-field/`, Plätze in `world-field.layout.ts`, ziehen oder Pfeiltasten) mit Auswahlring, Nachtleiste mit Trophäenstand und Menü, Filter und Suche, Fußfeld `world-panel/` mit Logo, Satz, Vorlesen, „Mehr“ (`world-details/`) und „Los geht’s!“. Lernstufenwahl in `level-select/` |
| Kapitelauswahl | `features/chapters/` | Route `theme/:themeId/timeline`: je Gebiet eine Hochformatkarte mit Titel, Trophäenstand, „Neu“ und Schloss samt Voraussetzung (`chapters.rules.ts`) |
| Welt melden | `features/main-hub/report-world/` | Dialog unter „Mehr“ der gewählten Welt und `services/report.service.ts` für die Spielersitzung |
| Basis | `features/base/`, `services/base-view.rules.ts`, `services/city-view.rules.ts` | Zeichner und Bausteine der gemalten Stadt; die Oberfläche steht unter „Stadtoberfläche“ ([ADR-053](decisions/053-gemalte-stadt-auf-2d-canvas.md)). `base.ts` hält Auswahl, Umriss und Werkzeug als Signale, alle Änderungen gehen durch `WorldActions.dispatch`. `city/` zeichnet und nimmt Zeiger und Tasten an: `city-canvas.ts` (Komponente), `city-projection.ts` (Raster zu Bild und zurück), `city-ground.ts` (Boden, Pflaster, Straßen, Brücken als Zwischenspeicher), `city-water.ts` (Ufer und Wasserfläche), `city-water-life.ts` (Glitzern und Dinge auf dem Wasser, [ADR-060](decisions/060-stadtboden-und-wasser.md)), `city-painter.ts` (Gebäude, Blasen, Baustelle, Farblauf), `city-sprite-box.ts` (Lage eines Bildes aus `sprite_base`, [ADR-061](decisions/061-bodenanker-und-pflaster-aus-der-strasse.md)), `city-sprites.ts` (Bilder je Zoomstufe, Treffer), `city-gestures.ts`, `city-palette.ts` (Farben aus Tokens), `district-memory.ts` (schon gezeigte Viertel). `city-note/` der Zettel mit Ausbauen, Versetzen, Abreißen und Aufbauen, `build-shelf/` das Regal, `building-list/` die Liste im Menü, `stock-dialog/` Lager und nächstes Ziel, `price/` Kosten mit Bild, `idea-board/` die Ansicht „Ideen“, `production-panel/` Herstellung und Abholen im Zettel (`services/production.rules.ts` rechnet, `services/production-view.rules.ts` die Texte, ADR-058). `base-view.rules.ts` rechnet Bestand und Rückmeldetexte, `next-step.rules.ts` den nächsten Zug, `idea.rules.ts` die Ideen, `city-land.rules.ts` Kaufviertel und Randstücke ([ADR-059](decisions/059-bauland-und-wachsende-stadt.md)), `order.rules.ts` die Aufträge (Zeit in Worten aus `time-text.ts`), `perks.rules.ts` die Wirkung der Stadt im Spiel, `city-view.rules.ts` Boden, Gebäude und Regal für die Ansicht |
| Memory | `features/events/memory/` | Eventtyp für 3 bis 8 Paare. Kartenreihenfolge aus dem Startwert des Events, gefundene Paare und gesehene Karten im laufenden Spielstand. Konfigurationsprüfung und Fehlgriffregel in `memory.types.ts` |
| Lichterfolge | `features/events/light-sequence/` | Beim Nachtippen startet die Vorführung nach `questionFinished` der `ui/task-card/`. Die Karte beobachtet das Ende der Ansage in `services/narration.service.ts`. Beim Fortsetzen eines Musters entfällt die Vorführung. Ansichtstypen und Konfigurationsprüfung in `light-sequence.types.ts`, Signaltöne in `services/game-sound.service.ts` |
| Atelier | `features/atelier/` | Route `theme/:themeId/atelier`. Zeigt alle Dinge mit `costs`, flickt sie über `WorldActions.dispatch` (`repair_item`) und führt danach in die Mission, die das Ding verlangt ([ADR-051](decisions/051-kraefte-als-gegenstaende.md)). Regeln in `services/economy.rules.ts`, nächster Zug in `services/next-step.rules.ts`. Die Kräfte erreichen das Klettern über `EventContext` (`features/episode/episode.ts`) und `events/platformer/skills.ts` |
| Kartenansicht | `features/map/` | Kapitelpfad eines Gebiets ([ADR-057](decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)): `map.ts` mit Rahmen, Weltleiste und Weiter-Knopf, `map.rules.ts` (Knoten, Zustände, Linien und Banner als reine Funktionen), `path-node/` (Level, Spezial, Boss, Belohnung, Hinweis, Entdeckung), `level-banner/` (Ziele, Belohnungen, Startknopf), `event-icons.ts` (Symbol und Name je Eventtyp). Anordnung in `services/path-layout.rules.ts`, Zieltexte und Belohnungszeilen in `services/level-goals.rules.ts` |
| Event Engine | `features/episode/` | Spielt die Eventliste einer Episode ab: Ablauf-Gerüst (`episode.ts`), Laufzustand inkl. Lauf-Startwert (`episode-run.ts`), Event Loader + Typ-Prüfungen (`event-type-map.ts`), Auflösung ausgelagerter Konfigurationen inkl. Pool-/Generator-Fassungen (`resolve-event-config.ts`, ADR-016), Ergebnis-Einsammlung, Wiedereinstiegs-Frage nach Abbruch (`resume-prompt/`), durchgehende Leiste mit Fortschritt, Bestwert und Sammelziel (`run-progress/`). Kein `@switch` über Eventtypen |
| Event-Komponenten | `features/events/<type>/` | Eine Komponente pro Eventtyp (`features/events/dialog/`, `features/events/multiple-choice/`, ...), dynamisch geladen über `ngComponentOutlet` |
| Laufen und Springen | `features/events/platformer/` | Eventtyp `platformer` ([ADR-047](decisions/047-platformer-auf-2d-canvas.md), [ADR-050](decisions/050-klettern-als-eventtyp.md)). `platformer.ts` ist die Komponente, `platformer-game.ts` der Lauf mit Fragen, Fehlern und Fundsachen, `platformer-stage.ts` Leinwand und Schleife, `platformer-renderer.ts` die Zeichnung in Weltfarben (`climb-colors.ts`) mit den Bildern aus `look` (`climb-look.ts`, geladen von `look-images.ts`): `figure-art.ts` und `pose.ts` Figur und Begleiter, `scenery.ts` und `masonry.ts` Fassaden, `backdrop.ts` Ebenen, `color-mask.ts` und `segment-colors.ts` Farbfluss, `darkness.ts` dunkle Stellen, `route-lines.ts` Zeilen unterwegs, `climb-progress.ts` der Zwischenstand am Haltepunkt. Regeln: `level.ts` (Level aus Textzeilen), `gates.ts` (Fragentore), `answer-places.ts` (Stehen auf Antwortblöcken), `physics.ts` (ein Rechenschritt), `body.ts` (Kollision), `terrain.ts` (Kacheln im jetzigen Zustand), `critters.ts`, `powers.ts` (Items), `skills.ts` (Schirm und Laterne), `bridge.ts` (Hilfe nach drei Stürzen), `fixed-step.ts`, `controls.ts` (Tasten und Finger), `camera.ts`. `services/climb.rules.ts` bucht die Fundsachen. `features/episode/stage-pause.ts` verbindet Level und Pausemenü, `ui/question-strip/` ist die Fragezeile über Spiel und Aufgaben |
| Ergebnis | `features/result/` | Neue Karten und Erfolge einzeln vor dem Ergebnis, danach Abschluss, Beute und Lagerverluste, Trophäen bei gewerteten Missionen und ein Hauptknopf zum nächsten Zug. Medaillen erscheinen wie Karten und Erfolge. Neben der ersten Fläche läuft höchstens eine Feier, ausgewählt in `services/celebration.rules.ts`. |
| Sammlung | `features/collection/` | Sammelkarten, Medaillen und Erfolge in einer wischbaren Reihe. Karten rasten ein, lassen sich mit der Maus ziehen, per Pfeiltasten durchgehen und im Dialog öffnen. Fehlende Stücke zeigen die Fundstelle oder die Bedingung, soweit im Content angegeben. |
| Verbundene Apps | `features/account/`, `services/account.service.ts` | Abschnitt in „Mein Profil“ zum Anzeigen und Trennen der OAuth-Verbindungen |
| Entwurfsvorschau | `features/draft-preview/`, `services/draft-preview.service.ts`, `ui/draft-preview-banner/`, `routing/draft-preview.interceptor.ts` | Einstieg über den Link des Agenten, Vorschau-Modus ohne Spielstand (Spielstand, Erfolge und Statistik nur im Speicher, `GameStateService.playerKey`), dauerhaftes Banner, Fehlermeldung an den Agenten über Abruffehler, fehlende Medien und unbehandelte Fehler |
| Anmeldung und eigenes Profil | `features/auth/`, `features/profile/`, `ui/avatar-picker/` | Anmeldung mit Name oder E-Mail, eigene Profilseite mit Bild, Name, E-Mail und Passwort, Dialog zur Bildauswahl und zum Fotozuschnitt |
| Nutzerverwaltung | `features/users/`, `services/user-admin.service.ts` | Betreiber legen Konten an, bearbeiten sie, wählen Rolle und Rechte (`user-scopes/`, Beschriftungen in `models/scopes.ts`), setzen Passwörter neu, sperren, entsperren und löschen über `/api/admin/users`. Der Zugang steht in „Mein Profil“. |
| Spielkonzepte | `features/concepts/`, `services/concept.service.ts` | Liste und Konzeptseite mit Lesen/Bearbeiten, Konflikt bei fremder Änderung (409), `concept-files/` (Bilder, Ton, 3D-Modelle) und `concept-history/` (Verlauf, Wiederherstellen) |
| Leitfäden („Designregeln“) | `features/guides/`, `services/guide.service.ts` | Lesen mit Verlauf; Betreiber bearbeiten (`guide/guide-editor/`), archivieren und entscheiden Vorschläge. `proposals/proposal/` zeigt alt und neu nebeneinander, `line-diff.ts` vergleicht zeilenweise |
| Auftragszentrale („Entwicklung“) | `features/development/`, `services/development.service.ts`, `models/development.types.ts`, `Controllers/DevelopmentController.php` | Vorschläge (`proposal-list/`, `proposal-detail/`), Auftragstafel (`job-board/`) und Auftragsseite (`job-detail/`). Die Knöpfe kommen aus `actions` der Antwort, jede Entscheidung läuft über `decision-dialog/`. Routen unter `/api/development` rufen `Board` und `Proposals` wie die MCP-Werkzeuge |
| Markdown und Rückfrage | `ui/markdown-view/`, `ui/confirm-dialog/`, `routing/unsaved-changes.guard.ts` | `render-markdown.ts` zeigt eingebettetes HTML als Text und Bilder als Links, damit Nutzertext nichts ausführt und nichts nachlädt. Ja/Nein-Dialog und Wächter gegen Weggehen mit ungespeichertem Text |
| Bildfläche | `ui/image-slot/` | Bild mit beschriftetem Platzhalter, wenn die Datei fehlt |
| Trophäenreihe | `ui/trophy-row/` | Trophäenplätze mit gesprochener Angabe, in Laufleiste und Ergebnis |
| Bilderfolge | `ui/picture-sequence/` | Spielt eine Folge (`animation`) einmal ab und bleibt auf dem Schlussbild stehen: Feier im Ergebnis und Szene einer Entdeckung (`features/map/discovery-dialog/`). Ohne ladbares Bild verschwindet die Fläche, bei reduzierter Bewegung steht sofort das Schlussbild |
| Aufheben und Ablegen | `ui/pick-place/` | Gemeinsame Bedienung für Aufgaben, bei denen etwas irgendwohin gehört: Vermittler (`pick-place.ts`) plus zwei Direktiven für Gegenstand und Ziel. Zwei Wege, eine Auswertung — antippen und antippen (trägt, weil tastaturfähig) oder mit dem Finger ziehen (Zugabe, über Pointer-Ereignisse). Genutzt von `sorting/`, vorgesehen für `ordering/` und `fill_gap/` |
| Aufgaben-Hülle | `ui/task-card/` | Gemeinsame Karte aller Aufgaben-Typen: Aufgaben-Tag, Frage mit Vorlese-Knopf (und automatischem Vorlesen), Platz für Aufgabenkörper und Feedback-Leiste. Eingang `fill` (Opt-in, nur Bildsuche): der Körper bekommt die restliche Bühnenhöhe statt sich am Inhalt zu bemessen |
| Spielrahmen | `ui/game-menu/`, `ui/round-button/`, `ui/main-button/`, `ui/stock-bar/`, `ui/note/`, `ui/toast/`, `ui/icon/` | Bausteine des neuen Rahmens ([ADR-049](decisions/049-rahmen-und-weltkleid.md)): Menü mit Wegen und Schaltern als nativer Dialog, Rundknopf, Hauptknopf und Nebenweg, Vorratsleiste, Zettel mit Vorlesen, kurzer Hinweis (`show(text)`), Symbole nach Namen aus `icon-paths.ts`. Die nächtlichen Vollbilder (Galaxie, Kapitelauswahl, Kapitelpfad) nutzen `ui/night-bar/`, `ui/night-button/`, `ui/trophy-icon/`, `ui/drag-scroll/`, `ui/space-sky/` (gezeichneter Weltraum) und die Mixins aus `styles/_night.scss`; Trophäen und Vorräte zählen `services/trophy.rules.ts` und `stock.rules.ts` |
| Neutraler Seitenrahmen | `ui/page-frame/`, `styles/_frame.scss` (`neutral-theme`), `styles/_page.scss` | Anmeldung und Kontoseiten: Zurück oben links, eine rollende Fläche, Zweck-Farben aus den neutralen Rahmenwerten |
| Weltkleid | `services/world-look.service.ts`, `services/world-look.rules.ts` | Liest `look` der Welt in der Route und setzt die `--look-*`-Tokens auf der App-Hülle; die Regeln leiten Schriftfarben und Linien ab |
| Musik und Geräusche | `services/music.service.ts`, `services/music.rules.ts`, `services/game-sound.service.ts`, `services/audio-output.service.ts`, `services/route-scene.service.ts` | Ein Stück zur Zeit mit Überblendung, leiser beim Vorlesen; welches gilt, bestimmen die Regeln aus Route, Welt und Mission. Geräusche aus `world.sounds`. Ein gemeinsamer `AudioContext` ab der ersten Berührung; Schalter „Ton“ und „Musik“ im Menü |
| Gemeinsame UI | `ui/content-error/`, `ui/speech-bubble/`, `ui/read-aloud-button/` | Meldung bei fehlgeschlagener Welt/Ort-Ladung mit Weg zurück; Sprechblasen; runder Knopf „Nochmal vorlesen" |
| Routing | `routing/` | `auth.guard.ts` stellt die Sitzung wieder her und leitet ohne Anmeldung auf `/login`. `profile-loaded.guard.ts` lädt das eigene Profil und öffnet für Spielrouten Spielstand, Statistik und Erfolge. Bei einem Ladefehler bietet `/spielstand-fehler` einen neuen Versuch an. `world-config.resolver.ts` lädt für Welt-Routen die Konfiguration. `session-expired.interceptor.ts` fängt abgelaufene Sitzungen ab. |
| Zentrale Services | `services/game-state.service.ts`, `services/content.service.ts`, `services/progress.service.ts`, `services/progress.rules.ts`, `services/run-store.service.ts`, `services/variation.ts`, `services/variant-history.service.ts`, `services/savegame.service.ts`, `services/achievement.service.ts`, `services/achievement.rules.ts`, `services/statistics.service.ts`, `services/narration.service.ts`, `services/auth.service.ts`, `services/profile.service.ts` | Aktive Welt/Profil-ID/Lernstufe (Profil-ID im Browser-Speicher, überlebt Neuladen), JSON-Content lesen, Fortschritt aus dem Spielstand des Profils + Freischaltregeln als reine Funktionen (ADR-009 löst ADR-006 ab; `ProgressService` trägt seit dem Kachel-Plan auch die Kachel-Freischaltung — `revealedTileIds`/`syncRevealedTiles`, gespeicherte Hochwassermarke, ADR-020), der eine angefangene Lauf im Spielstand derselben Welt inkl. Startwert-Vergabe, das Variationssystem als reine Zufallsfunktionen (`seededRandom`, `shuffle`, `selectFromPool`, `generateInteger`, `resolveTemplate`, `satisfiesConstraints` — ADR-016) und die App-Neustart-feste Meidungsliste zuletzt benutzter Pool-Fassungen je Aufgabe, Laden der Spielstände über das Journal, erreichte Erfolge mit demselben Puffer + Auswertung der Content-Bedingungen als reine Funktionen (ADR-010), über alle Läufe wachsende Statistiken mit demselben Puffer, aber als Warteschlange additiver Zuwächse statt eines ersetzenden Stands (Plan Phase 8), Vorlesemodus + Sprachausgabe, angemeldeter Benutzer (Sitzung selbst bleibt im HttpOnly-Cookie), eigenes Spielerprofil (laden, Anzeigenamen und Bild ändern). **`ContentService` ist die einzige Ladestelle für Content** — dort hängt später der Offline-Cache (Meilenstein 6) |
| Content-Typen | `models/` | TypeScript-Abbild des JSON-Schemas (`content.types.ts`), der Ladezustände (`game-state.types.ts`) und der Anmeldung/Profile (`auth.types.ts`) |
| Design-Tokens | `frontend/src/styles/` | `_tokens.scss` (Farben, Schrift, Abstände, Radien), `_fonts.scss` und `_motion.scss` (Bildfolgen, die mehrere Komponenten teilen); global über `src/styles.scss` eingebunden |

**Ist-Stand:** Galaxie, Kapitelauswahl und Kapitelpfad sind nächtliche Vollbilder. Lernstufenwahl, Dialog, Ergebnis und Sammlung tragen den Spielrahmen. Die Aufgaben laufen über den Event Loader mit ihren Aufgabenkomponenten. Die Basis ist die gemalte Stadt.

### Routen (Frontend)

| Adresse | Screen |
|---|---|
| `login` | Anmeldebildschirm (`features/auth/login.ts`), ohne Wächter |
| `profile` | Mein Profil (`features/profile/my-profile.ts`), mit Sitzung und eigenem Profil |
| `users` | Nutzerverwaltung (`features/users/`), `adminGuard` leitet Konten ohne Betreiberrecht in die Galaxie um. `authorGuard` hält Spieler ebenso von `concepts` und `guides` fern |
| `concepts`, `concepts/:id` | Spielkonzepte; `concepts/new` ist ein noch nicht gespeichertes Konzept |
| `guides`, `guides/:slug` | Leitfäden |
| `guide-proposals`, `guide-proposals/:proposalId` | Offene Vorschläge, `adminGuard` |
| `development`, `development/jobs`, `development/proposals/:id`, `development/jobs/:id` | Auftragszentrale, `authorGuard`; entscheiden kann nur der Betreiber |
| `profiles` | Alte Adresse, leitet in die Galaxie um |
| `account` | Alte Adresse, leitet auf `/profile` um |
| `spielstand-fehler` | Ladefehler mit neuem Versuch und Abmeldung (`features/profile/profile-load-error.ts`), nur `authGuard` |
| `draft-preview/:token` | Einstieg der Entwurfsvorschau (`features/draft-preview/`), nur `authGuard`; setzt den Vorschau-Modus (`services/draft-preview.service.ts`) und springt auf Karte oder Mission |
| `` (leer) | Galaxie (`features/main-hub/`) |
| `theme/:themeId/level` | Lernstufen-Auswahl (`features/main-hub/level-select/`) |
| `theme/:themeId/timeline` | Kapitelauswahl (`features/chapters/`) |
| `theme/:themeId/atelier` | Atelier (`features/atelier/`), nur bei Welten mit Basis |
| `theme/:themeId/collection` | Sammlung der Welt (`features/collection/`) |
| `theme/:themeId/map/:mapId` | Kapitelpfad (`features/map/`) |
| `theme/:themeId/episode/:episodeId` | Episode, spielt die Eventliste ab (`features/episode/`) |

Die Galaxie und die Welt-Routen verlangen `authGuard` und `profileLoadedGuard`. Die Welt-Routen laden zusätzlich die Welt-Konfiguration über `worldConfigResolver`. Der Profilwächter leitet auf die Lernstufen-Auswahl um, wenn der Welt eine aktive Stufe fehlt.

## Backend (`backend/src/`)

Struktur übernommen aus promptigofant (gleiches Muster, eigenes Repo):

| Ordner | Zweck |
|---|---|
| `Controllers/` | HTTP-Endpunkte (Content-API, User-API, Savegame-API) |
| `OAuth/`, `Auth/` | Autorenrouten, Clientregistrierung, Rechteauswahl, Zugriff, Rate-Limit und Audit. `Controllers/AccountController.php` nutzt `OAuth/Connections.php` für Liste und Widerruf per Spielersitzung. |
| `Mcp/` | Streamable HTTP, Autorenwerkzeuge und Engine-Auskunft einschließlich Mediengrenzen. `AgentGuide.php` baut die Anweisung beim Verbinden und `get_agent_guide` aus Leitfäden (Startfassung in Migration 047) und blendet Zeilen mit unsichtbaren Werkzeugen aus |
| `Authoring/Drafts.php`, `DraftBatch.php`, `DraftReader.php`, `DefinitionSchema.php` | Entwürfe auf leerer oder veröffentlichter Basis, revisionsgebundene Inhaltsänderungen, Leseansicht und Validierung gegen die versionierten Schemata |
| `Authoring/AssetUploads.php`, `AssetImport.php`, `AssetValidator.php`, `SvgGeometry.php`, `GlbStats.php` | Einmal-Upload, HTTPS-Import, Kontoquote und Medienprüfung zwischen `storage/quarantine/` und `storage/drafts/` |
| `Authoring/Jobs.php`, `Scene/Generators.php` | Auftrags-Queue für Bild, Sprache und Gebäude einschließlich Leihfrist, Konto- und Gesamtquote. Generatoren mit Eingabeprüfung und Cache für GLB-Builds |
| `Services/` | `ContentService` prüft den Zugriff auf Release und Katalog, `ContentReader` löst Manifest, Welt, Mission, Event und Medium einmalig aus einer `ContentSource` auf (`ReleaseSource` für Releases, `PackageSource` für Vorschaupakete), `ContentFileService` liefert Medien, Profilbilder und Engine-Ansagen nach Sitzungsprüfung. `AuthService` prüft Konto und Token. |
| `Accounts/`, `Controllers/UserAdminController.php`, `AccountController.php`, `ProfileController.php`, `Mcp/AccountTools.php`, `Services/AvatarStorage.php` | Betreiber verwalten Konten im Browser und per MCP (gemeinsame Fachlogik in `Accounts/`, Betreiberkonten geschützt), Nutzer ändern E-Mail, Passwort und Profil. Eigene Bilder liegen geschützt in `storage/avatars/`. [Kontenmodell](decisions/046-ein-nutzer-ist-ein-spieler.md) |
| `Development/{Board,Proposals}.php`, `Mcp/DevelopmentTools.php` | `Board`: Entwicklungsaufträge in derselben Tabelle `jobs` mit Zuständen, Übernahme über alle Konten, Vorgängern, Verlauf und Entscheidungen des Betreibers. `Proposals`: Vorschläge aus Spielkonzepten, Pläne und einzelne Aufträge. `DevelopmentTools` lenkt gemeinsame Werkzeuge wie `claim_job` dorthin um. [Eine Auftragswarteschlange](decisions/055-eine-auftragswarteschlange.md) |
| `Documents/`, `Mcp/DocumentTools.php`, `Controllers/ConceptController.php`, `GuideController.php` | Spielkonzepte mit Versionen und Dateien (`storage/concepts/`), geschrieben per MCP und im Browser. Leitfäden mit Verlauf: Vorschläge per MCP, Freigabe und direkte Änderung nur durch Betreiber im Browser oder per MCP, Startfassung in Migration 041. [Dokumente der Autorenebene](decisions/048-konzepte-und-leitfaeden-als-dokumente.md) |
| `Repositories/` | MySQL-Zugriff (users, player_profiles, savegames_v2, player_achievements, statistics) |
| `Middleware/` | Herkunftssperre (`CorsMiddleware`) und Anmelde-Token (`JwtAuthMiddleware`) |
| `Validators/` | Request-Validierung (respect/validation) |
| `Authoring/Assets.php`, `DraftValidator.php`, `DraftGraph.php`, `VariantRules.php`, `LookRules.php` | Weltgebundene Medien und Entwurfsprüfung, einschließlich Lesbarkeit des Weltkleids. Lokale Einrichtung und Prüfung über `backend/bin/local-media.php`. |
| `Authoring/Access.php` | Prüft MCP-, CLI- und Spielerkontext, Weltbesitz, Spielrechte und Beitragsrechte (Beitragsentwurf, Beitragsbasis, Medien eines Beitrags). Lokale Konten und Grants über `backend/bin/local-accounts.php`. |
| `Authoring/Releases.php`, `ReleaseWorkflow.php`, `LocalPreview.php`, `OwnerRequests.php` | Paketbau und Aktivierung (mit fester Galaxie-Platzvergabe) für lokale Vorschau und Server, Einreichung, Veröffentlichung, Versionsliste und Rückrollen per MCP, gemeinsamer Wiederholungsschutz der Owner-Aktionen |
| `Authoring/DraftPreview.php`, `Controllers/DraftPreviewController.php` | Entwurfsvorschau: kurzlebiger Link (60 Minuten, nur Token-Hash gespeichert), Routen `/api/draft-preview/{token}/…` mit Welt, Manifest, Mission, Event, Medien und Fehlerbericht, MCP `preview_draft` und `get_preview_report` |
| `Authoring/Sharing.php` | Teilen per Benutzername, Freigabeliste, Widerruf, Verlassen und Sichtbarkeit `private`/`community` per MCP |
| `Authoring/ProgressionValidator.php`, `CommunityGate.php` | Erreichbarkeit einer Basiswelt: Bedingungen, Fixpunkt, Nachweis über `required_path` mit den Rechenregeln des Browsers, Übergänge für Altwelten. Community-Vertrag beim Umschalten, Veröffentlichen und Rückruf mit Beleg `community_approved_at` (Migration 038, [ADR-041](decisions/041-erreichbarkeit-und-community-vertrag.md)) |
| `Authoring/StoryCanon.php`, `ContributionPolicy.php` | Weltkanon (`world_bible`, `story_arc`, `story_fact`): Bezugsprüfung, Ablösemarker, Story-Abschnitt in `get_world`, Story-Auswirkungen im Diff, Missionsgraph. Beitragsrichtlinie je Welt per `set_contribution_policy` (Migration 033) |
| `Authoring/Contributions.php` | Beiträge zu fremden Welten: Einreichen mit Diff-Hash und Medienfreigabe, Liste, Ansicht mit Diff, Entscheidungen und Konflikten, Rebase, Zurückziehen (Migration 034). Anlegen über `Drafts::beginContribution`, Rechte in `Access` |
| `Authoring/ContributionReview.php`, `MergePlan.php` | Seite des Owners: Entscheidung über eine eingereichte Revision, Übernahme in einen Owner-Entwurf mit Lizenzprüfung und Vollprüfung (Migration 035). `MergePlan` ist der dreiseitige Abgleich je Objekt für Übernahme und Rebase. Credits im Manifest baut `Releases` |
| `Migrations/` | MySQL-Schema-Migrationen |
| `Database/` | Connection/PDO-Setup |
| `Exceptions/` | Domänen-Exceptions |
| `Http/` | Request/Response-Helper |
| `public/` | `index.php` und `content-gate.php` prüfen die Sitzung mit Datenbankzugriff. Weltzugriff über `Authoring/Access.php` |
| `Authoring/Moderation.php`, `Controllers/ReportController.php` | Weltmeldungen über Spielersitzung und MCP, Betreiberentscheidungen und Audit. [Betrieb](operations/moderation.md) |

Die Liste der ohne Sitzung erreichbaren Routen steht in `public/index.php` unter `OPEN_ROUTES`. `SetupController` legt über `POST /api/setup/user` mit `X-Setup-Token` nur das erste Konto an. `AuthService` begrenzt Fehlversuche für Browser und OAuth. `UserRepository::endAccess` beendet bei Sperre und administrativer Passwortänderung die Sitzungen und App-Zugänge. Der eigene Passwortwechsel erhält verbundene Apps.

`AutoMigrator` zieht ausstehende SQL-Dateien aus `Migrations/sql/` bei API-Aufrufen nach. `AUTO_MIGRATE` schaltet ihn ab. `MigrateController` ermöglicht die manuelle Ausführung. Die Kommandozeilenwerkzeuge `backend/bin/migrate.php` und `backend/bin/create-user.php` brauchen direkten Datenbankzugriff. `Controllers/BackupController.php` liefert über `Services/DatabaseDump.php` den geschützten Datenbankabzug. Die Wiederherstellungsprobe liegt unter `tools/backup/`.

## Basiswelt und Autorenkatalog

`data/_authoring/schemas/v1/` und `v2/` enthalten die Definitionen. `backend/src/Mcp/ContentSchemaCatalog.php` steuert die Freigabe, `backend/src/Authoring/EconomyCatalog.php` prüft die Bezüge und `backend/src/Services/ContentReader.php` liefert die Spieldaten. `frontend/src/app/services/catalog.rules.ts` übersetzt sie für Vergabe, Basis und Journal. Siehe [ADR-037](decisions/037-katalog-und-spielerprojektion.md).

## Datenpools und dynamische Felder

`backend/src/Authoring/DataPools.php` prüft Pools und findet ihre Verweise und Medien, `DataFlow.php` prüft Ausgaben und `$bind` einer Mission auf Pfad, Typ und Reihenfolge. `ContentReader::dataPool` liefert Pools für Release und Vorschau. Im Browser lädt `ContentService.getDataPool` sie, `services/data-context.ts` schreibt Ausgaben und setzt Werte ein, die Typen stehen in `models/dynamic-data.types.ts`. Siehe [ADR-038](decisions/038-datenpools-und-dynamische-felder.md).

`services/data-draw.ts` wählt Einträge, `services/data-compose.ts` kombiniert Werte. `features/episode/resolve-data.ts` bereitet Aufgaben und Ergebnisse auf. `features/events/data-step/` schließt unsichtbare Schritte über denselben Lauf ab.

`backend/src/Authoring/MissionFlow.php` spielt Missionen in der Vollprüfung mit allen Ziehungen und Runden durch. `PoolDraws.php` entspricht dabei `data-draw.ts`, `DataValues.php` entspricht `data-compose.ts` und `data-context.ts`. Beide Seiten nur gemeinsam ändern. `backend/src/Mcp/MechanicGuide.php` erzeugt die Mechanikbeschreibung für `get_schema` aus Schema, `DataFlow` und `data/_authoring/schemas/v2/mechanics.json`.

`backend/src/Authoring/LevelRules.php` prüft die Form eines Kletterlevels wie `level.ts` und `gates.ts` im Browser. `LevelRoutes.php` urteilt, ob es schaffbar ist: Es sucht auf dem Bewegungsgraphen aus `LevelGraph.php`, die Sprungweiten stehen in `LevelReach.php` und gelten nur zusammen mit `physics.ts` und `skills.ts`. `MissionRewards.php` prüft Sternmodus, Sammelziel, Folgenbilder, Entdeckungen und die zählenden Erfolge. `MissionPowers.php` sagt, welche Kräfte eine Mission verlangt und welche ein Spieler der Welt haben kann. `ClimbRules.php` prüft Tore, Fundsachen und Abschnitte und rechnet für `ContentReader` aus, was ein Lauf höchstens einbringt. Beide Seiten nur gemeinsam ändern, danach `tools/platformer/check-levels.php` und `probe.cjs` laufen lassen.

`data/_authoring/schemas/v2/referenzmissionen.json` enthält die drei Referenzmissionen (Fantasienamen, Rechenschatz, Farbenlabor) samt Welt, Karte und Pools als `operations` für `apply_changes`. Sie dürfen nur Content und Mechaniken nutzen, die `get_schema(type, 2)` beschreibt.

`frontend/src/app/services/award.rules.ts` vergleicht jede vorgemerkte Karte oder jedes Paket mit den Vergabestellen, die `ContentReader::economy` je Mission ausliefert, und wählt Vergaben aus einer freigegebenen Auswahl (`choice`). `EpisodeRun.offerAward` sichert die Wahl vor der Anzeige im Schrittzustand, `features/events/reward/` zeigt sie mit Name und Bild aus `rules.labels` (`catalog.rules.ts`). `backend/src/Authoring/AwardRules.php` prüft Karten, Pakete und Grenzen der Auswahl in `DraftGraph` und `MissionFlow`. Siehe [ADR-039](decisions/039-durchrechnung-und-vergabestellen.md) und [ADR-040](decisions/040-dynamische-vergaben-und-bildebenen.md).

Für Runden prüft `backend/src/Authoring/RoundRules.php` den Abschnitt und die Auslöser. `features/episode/rounds.ts` berechnet Übergänge und Aufgabenzahl. `EpisodeRun` sichert Rundenwechsel, Eingaben und Enthüllungen über das Journal. `features/events/data-step/presentation.ts` löst die beiden Seiten für sichtbare Ziehungen und `reveal` auf, auch den Bildstapel `layered_image` (`layers`, geordnet nach `z_index` und Listenreihenfolge, Maße in Prozent der Bezugsfläche). `RoundRules::LAYER_ROLES` und `DataFlow` prüfen seine Medienrollen.

## Projektstamm

| Datei / Ordner | Zweck |
|---|---|
| `tools/worker/` | Lokaler Node-Worker für Bild, Sprache und Gebäude. Gemeinsame Queue in `backend/src/Authoring/Jobs.php`. Einzeilige Vertonung über `data/_authoring/voice-tools/generate_line.py`. |
| `backend/src/Scene/` | Generatorkatalog, Budget und Manifestprüfung. Parameter in `data/_authoring/schemas/v1/generators/`, GLB-Erzeugung in `tools/worker/generators/`, isolierte Vorschau in `tools/m0/scene/`. |
| `tools/m2/probes/` | Proben gegen questoria.info mit dem JS-MCP-SDK: Anmeldung für die Abnahmekonten (`login.mjs`), Strato-Grenzen, Abnahme- und Sicherheitsliste (`acceptance.mjs`), Aufträge und Gebäude (`jobs.mjs`), Entfernen der Probewelten (`probewelten-loeschen.sql`). Zustand und Tokens liegen in einem Ordner außerhalb des Repos. |
| `tools/platformer/` | `probe.cjs` rechnet Sprungweiten, Steuerung, Items und Kräfte nach und sucht die Prüflevel in `levels/` ab (Dächer, Turm, Hof): was ist mit welcher Kraft erreichbar, was ohne sie nicht (`explore.cjs`). Über die acht ganzen Level `good-*` und `bad-*` urteilen Browserregeln (`verdict.cjs`) und Server (`check-levels.php`), beide nehmen auch eigene Leveldateien als Argument. `rules.cjs` bündelt dafür die Regeln aus dem Frontend |
| Stadtoberfläche | `features/city/`, `services/city-scene.service.ts`, `services/build-menu.rules.ts`, `routing/city-entry.guard.ts`, `styles/_city.scss` | Route `stadt/:themeId` (`stadt` und `theme/:themeId/base` leiten dorthin). `city.ts` führt Karte, Leisten und Fenster zusammen, `services/` darin hält Auswahl (`CityHand`), Wege (`CityRoad`) und Züge (`CityFeedback`). `city-header/`, `city-footer/`, `build-menu/`, `build-info/`, `store-sheet/`. Zeichnen und Gebäudezettel kommen weiter aus `features/base/` (`city/`, `city-note/`, `price/`, `idea-board/`, `production-panel/`, `building-list/`); `features/base/base.ts` hat keine Route mehr |
| `tools/city/` | `probe.cjs` spielt die Stadtregeln in der Probestadt aus `town.cjs` durch, auch doppelte Züge, zwei Tabs und einen alten Spielstand, und misst die Größe eines vollen Stands. `shared.cjs` enthält die Fälle mit mehreren Welten in einer Stadt. Über die gemeinsamen Fälle in `cases/` (Abwandlungen der Beispiele aus `mechanics.json` mit erwartetem Grund) urteilen Browserregeln (`cases.cjs`) und Server (`check-cases.php`). `rules.cjs` bündelt dafür die Regeln aus dem Frontend mit den Stummeln aus `tools/m3/` |
| `tools/m3/`, `data/_authoring/examples/m3/` | Beispielwelten Signalhafen und Wolkengarten samt Beitrag und Folgerelease als MCP-Eingaben (`examples/m3/*.json`, Anleitung und Salden in dessen README). `run.sh` baut sie über die Werkzeugschicht in der Wegwerf-Datenbank und spielt sie mit den Browser-Regeln durch (`probe.ts`, gebündelt durch `build.cjs`, Angular ersetzen `ng-stub.ts` und `journal-stub.ts`). Zwischenstände liegen in `M3_WORK`, nie im Repo. |
| `data/_authoring/examples/laternenhof/` | Beispielwelt mit Planetenbild, Panorama, fünf Laufabschnitten, zwei Bildfragen und automatischer Lichterfolge. `laternenhof.json` enthält die MCP-Eingaben. `medien.json` beschreibt Bilder, Laufposen und Stimmen. Die Medien liegen außerhalb von Git. |
| `data/_authoring/image-tools/city_sprite.py` und `city_base.py`, `image-prompts/CITY.md` | Rezept und Nachbearbeitung für Stadtbilder: freistellen, Bodenpunkte vorschlagen und prüfen, `sprite_base` schreiben, auf Grundflächenbreite bringen, Kacheln nahtlos, Sichtblatt; der Worker ruft dasselbe bei `footprint` |
| `tools/check.ps1`, `.verwalter/stationen.json` | Syntax, Lint und Build in einem Lauf, vom Verwalter vor jeder Fertigmeldung einer Umsetzung gestartet |
| `tools/testdb/` | Lokale Wegwerf-MySQL für Prüfskripte (`testdb.ps1 start`, `reset`, `stop`). Prüfskripte binden `bootstrap.php` ein und laden nie `backend/.env`, die auf die Produktivdatenbank zeigt. |
| `docs/operations/`, `tools/backup/` | Betriebsanleitungen für Sicherung, Wiederherstellung und Moderation, Werkzeuge zur Wiederherstellung einer Sicherung |
| `deploy.cmd` | Standardlauf für Backend und Frontend, Profilbilder separat mit `avatars` |
| `deploy.env.example` | Vorlage für die Zugangsdaten; die echte `deploy.env` liegt nicht im Git |
| `api-bridge/` | Die Dateien, die im ausgelieferten Bereich stehen und auf das Backend daneben zeigen ([ADR-003](decisions/003-backend-ausserhalb-des-webbereichs.md)): `index.php` (Schnittstelle), `content-gate.php` (Weiche vor den Content-Dateien), `diag.php` (Serverauskunft). Landen auf dem Server unter `public/api/` |
| `backend/serve.cmd` | Startet den lokalen PHP-Entwicklungsserver auf Port 8000 (`backend/dev-router.php` als Weiche: `/content/` durch `public/content-gate.php` — dieselbe Sitzungsprüfung wie auf dem Server —, alles andere durch `public/index.php`) — nur für die Entwicklung, nie deployen |
| `frontend/proxy.conf.json` | Leitet `/api` und `/content` beim lokalen Entwickeln an `localhost:8000` weiter (`backend\serve.cmd`) — so laufen die Aufrufe im Code relativ, lokal wie in Betrieb |

## Content-Repository (`data/`)

| Ordner | Zweck |
|---|---|
| `frontend/public/.htaccess` | Leitet `/content/` an die API-Brücke weiter. `data/.htaccess` sperrt direkten Zugriff. |
| `data/_authoring/` | Autorenablauf, verbindliche Schema- und Medienreferenz, Welt-Bauprompt und versionierte Schemata. [Verbindungsanleitungen für Chat-Clients und CLIs](../data/_authoring/CLIENTS.md) |
| `backend/storage/drafts/`, `quarantine/` | Registrierte Entwurfsmedien und temporäre Uploads außerhalb des Webroots |
| `backend/storage/packages/`, `releases/`, `builds/` | Geprüfte Pakete, unveränderliche Releases und zwischengespeicherte GLB-Builds |
| `backend/resources/engine/` | Feste Ansagen aus `generate_engine_lines.py` unter `/content/audio/engine/` |
| `data/themes/nachtatelier/` | Arbeitsbilder der Welt Nachtatelier, Drive-Junction auf `H:\Meine Ablage\U105_Questoria\nachtatelier` (nicht in Git) |
| `data/avatars/` | Profil-Avatare, Drive-Junction auf `H:\Meine Ablage\U105_Questoria\avatars` (nicht im öffentlichen Repo), ausgeliefert über `GET /content/avatars/<datei>` — Auswahl in `AVAILABLE_AVATARS` (`frontend/src/app/models/auth.types.ts`) |
| `data/themes/…` (alle folgenden Zeilen) | **Altbestand, lokal seit 15.12.2026 gelöscht.** Welten kommen ab M1 über MCP; die Zeilen beschreiben das alte Format, das M1 zurückbaut |
| `data/themes/<theme_id>/world_config.json` | Lernstufen, Kapitelauswahl (`arc_overview`), Kapitelpfade (`maps[]`), Erfolgs-Katalog (`achievements[]`, ADR-010) |
| `data/themes/<theme_id>/cards.json` | Kartenformat + alle Sammelkarten der Welt |
| `data/themes/<theme_id>/episodes/` | Eine Episode je Datei: Hintergrund + Eventliste (Dialoge inline) |
| `data/themes/<theme_id>/events/` | Ausgelagerte Event-Konfigurationen, eine Variante pro Lernstufe |
| `data/themes/<theme_id>/{maps,backgrounds,sprites,audio,cards,answers,achievements}/` | Assets, siehe `data/_authoring/ASSET_REQUIREMENTS.md` |

Vollständiges Content-Schema (verbindlich): `data/_authoring/JSON_SCHEMA_REFERENCE.md`.
Visuelles Zielbild dazu: `docs/design/README.md`.
