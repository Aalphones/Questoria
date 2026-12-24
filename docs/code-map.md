# Code Map — Questoria

Feature → Ordner, grob gehalten (kein Zeilen-Tracking — das veraltet sofort
und lügt dann). Ziel: „wo ist Feature X" wird ein Read statt N Greps.

## Spielstände

`frontend/src/app/models/economy.types.ts` beschreibt die Basisregeln. `services/economy.rules.ts` prüft Raster, HQ, Voraussetzungen und Kosten. `services/production.rules.ts` rechnet Zeit und Lager ab, auch vor einem Rezeptwechsel. `services/reward.rules.ts` berücksichtigt reservierten Platz bei Missionsvergaben ([ADR-036](decisions/036-basis-und-produktion.md)).

`services/progression.rules.ts` wertet Zugänge von Basiswelten aus (Bedingung, Kartenvorgänger, dauerhaft erreichte Gebiete und Missionen), nennt die fehlende Mission oder Gebäudestufe und bucht Übergänge für Altprofile. `reduce` in `world-actions.ts` sichert neu erfüllte Zugänge mit jedem Zug. `routing/world-config.resolver.ts` prüft Gebiet und Mission vor dem Besuch und leitet gesperrte Direktlinks um. `ContentService.openWorld` entscheidet über einen Releasewechsel, `keepsEconomy` in `catalog.rules.ts` über die Verträglichkeit der Wirtschaftskataloge ([ADR-041](decisions/041-erreichbarkeit-und-community-vertrag.md)).

`frontend/src/app/models/{savegame,world-progress}.types.ts` definiert Zustand und Weltfortschritt. `services/savegame-codec.ts` liest v2 und v3 und begrenzt die Schreibgröße. `services/world-actions.ts` enthält alle Änderungen als Aktionen (`reduce`, `replay`, `WorldActions.dispatch`), `services/save-journal.ts` das IndexedDB-Journal, `services/save-reconcile.ts` den Abgleich mit dem Serverstand als reine Funktionen, `services/save-sync.service.ts` Versand und Zurücksetzen. `services/savegame.service.ts` lädt und zeigt die Stände, `services/legacy-save-import.ts` übernimmt alte Sitzungspuffer. `ui/hud/save-status/` zeigt Speicherort und Konflikte. Unter `backend/src/` prüfen `Controllers/SavegameController.php` und `Validators/SavegameValidator.php` den Zugriff und das Format. `Repositories/SavegameRepository.php` schützt Revision und Version in `savegames_v2` ([ADR-034](decisions/034-spielstand-und-konflikte.md)).

## Namensschema (Layer-übergreifend)

Ein Feature heißt in jedem Layer gleich (snake_case im Content, kebab-case
im Frontend-Ordnernamen, PascalCase in PHP-Klassen):

| Layer | Muster | Beispiel |
|---|---|---|
| Angular Feature | `frontend/src/app/features/<feature>/` | `features/main-hub/`, `features/timeline/` |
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
| Main-Hub | `features/main-hub/` | Zwei Screens: Planetenkarte (Welten auf festem Platz `galaxy_slot` der endlosen Galaxiekarte `ui/galaxy-canvas/`, Menü, Suche und Heimkehr oben, gewählte Welt unten links, „Weiterspielen“ oder „Spielen“ unten rechts, Suchblatt aus `galaxy-filter/` mit „Alle / Meine / Geteilt / Community“ sowie „Alle Nutzer“ für Betreiber, `world-details/` hinter „Mehr“ mit Autor, Erfolgen und „Welt melden“, Auswahlregeln in `main-hub.rules.ts`) und `level-select/` mit der Lernstufen-Auswahl (`difficulty-picker/`) |
| Welt melden | `features/main-hub/report-world/` | Dialog unter „Mehr“ der gewählten Welt und `services/report.service.ts` für die Spielersitzung |
| Basis | `features/base/`, `services/base-view.rules.ts`, `ui/info-hint/` | Route `theme/:themeId/base`. `base-grid/` das Raster mit Zellknöpfen, Gebäuden und Vorschau, `shortfalls/` fehlendes Material mit Quelle, `collection-list/` die Sammelansicht. `base-view.rules.ts` rechnet Ansichtsdaten rein aus Welt, Regeln und Spielstand (Bestand, bereit, Platzprüfung, nächstes Ziel, Rückmeldetexte). Alle Änderungen gehen durch `WorldActions.dispatch`. `ui/info-hint/` ist das optionale „i“ für Touch und Tastatur. Der Zugang „Basis“ steht im `ui/hud/` und erscheint nur bei Basisvertrag, der Resolver leitet Direktlinks ohne Basis um |
| Timeline | `features/timeline/` | Etappenkarte pro Welt, Fortschrittsmarkierung mit Sternen, `ui/map-panel/` mit „Fortschritt zurücksetzen". Vier Sichtbarkeits-Zustände pro Etappe (erkundet/aktuell/entdeckt/unbekannt, ADR-024) — unabhängig von `ProgressState` |
| Map | `features/map/` | Interaktive Ortskarte pro Arc — Orte als Punkte, Routen, Kompassrose, `ui/map-panel/` mit dem Zwischenstand der Karte. Dieselben vier Sichtbarkeits-Zustände wie die Timeline (ADR-024) |
| Event Engine | `features/episode/` | Spielt die Eventliste einer Episode ab: Ablauf-Gerüst (`episode.ts`), Laufzustand inkl. Lauf-Startwert (`episode-run.ts`), Event Loader + Typ-Prüfungen (`event-type-map.ts`), Auflösung ausgelagerter Konfigurationen inkl. Pool-/Generator-Fassungen (`resolve-event-config.ts`, ADR-016), Ergebnis-Einsammlung, Wiedereinstiegs-Frage nach Abbruch (`resume-prompt/`). Kein `@switch` über Eventtypen |
| Event-Komponenten | `features/events/<type>/` | Eine Komponente pro Eventtyp (`features/events/dialog/`, `features/events/multiple-choice/`, ...), dynamisch geladen über `ngComponentOutlet` |
| Laufen und Springen | `features/events/platformer/` | Regeln ohne Eventtyp ([ADR-047](decisions/047-platformer-auf-2d-canvas.md)): `level.ts` (Level aus Textzeilen), `physics.ts` (ein Rechenschritt), `body.ts` (Kollision), `terrain.ts` (Kacheln im jetzigen Zustand), `critters.ts`, `powers.ts` (Items), `skills.ts` (Schirm und Laterne), `bridge.ts` (Hilfe nach drei Stürzen), `fixed-step.ts`, `controls.ts` (Tasten und Finger), `camera.ts` |
| Probestück | `features/probe/` | „Dächer der Altstadt“ unter `/probe`, nirgends verlinkt: `levels.ts` (Dächer, Turm, Hof mit Häusern und Türen), `probe-game.ts` (Schleife, Türen, Spielstand), `probe-stage.ts` (ein Abschnitt im Spiel), `atelier/` (Raum, Nahansicht mit Flicken, gezeichnete Bausteine), `town/` (Altstadt im Fenster und im Schluss), `finale/`, `probe-state.ts` (Regeln für Fäden, Knöpfe, Flicken und Schluss), `probe-store.ts` (Spielstand im Browser), `probe-glance.ts` (Kamerablick), Zeichnung (`probe-renderer.ts`, `-scenery`, `-house-art`, `-backdrop`, `-foreground`, `-color-mask`, `-darkness`), `probe-lines.ts` (Sprechblasen), Geräusche, Musik, Menüs. Als ein Ordner löschbar |
| Ergebnis | `features/result/` | Sterne, Statistiken, Erfolge, Banner für die neu gewonnene Sammelkarte |
| Sammelkarten | `features/cards/`, `features/cards/print/` | Trophäenhalle (Gruppen, Filter, Detail, Druckauswahl) und A4-Druckbogen |
| Verbundene Apps | `features/account/`, `services/account.service.ts` | Abschnitt in „Mein Profil“ zum Anzeigen und Trennen der OAuth-Verbindungen |
| Entwurfsvorschau | `features/draft-preview/`, `services/draft-preview.service.ts`, `ui/draft-preview-banner/`, `routing/draft-preview.interceptor.ts` | Einstieg über den Link des Agenten, Vorschau-Modus ohne Spielstand (Spielstand, Erfolge und Statistik nur im Speicher, `GameStateService.playerKey`), dauerhaftes Banner, Fehlermeldung an den Agenten über Abruffehler, fehlende Medien und unbehandelte Fehler |
| Anmeldung und eigenes Profil | `features/auth/`, `features/profile/`, `ui/avatar-picker/` | Anmeldung mit Name oder E-Mail, eigene Profilseite mit Bild, Name, E-Mail und Passwort, Dialog zur Bildauswahl und zum Fotozuschnitt |
| Nutzerverwaltung | `features/users/`, `services/user-admin.service.ts` | Betreiber legen Konten an, bearbeiten sie, setzen Passwörter neu, sperren, entsperren und löschen über `/api/admin/users`. Der Zugang steht in „Mein Profil“ und im Profilmenü der Kopfleiste. |
| Spielkonzepte | `features/concepts/`, `services/concept.service.ts` | Liste und Konzeptseite mit Lesen/Bearbeiten, Konflikt bei fremder Änderung (409), `concept-files/` (Bilder, Ton, 3D-Modelle) und `concept-history/` (Verlauf, Wiederherstellen) |
| Leitfäden („Designregeln“) | `features/guides/`, `services/guide.service.ts` | Lesen mit Verlauf; Betreiber bearbeiten (`guide/guide-editor/`), archivieren und entscheiden Vorschläge. `proposals/proposal/` zeigt alt und neu nebeneinander, `line-diff.ts` vergleicht zeilenweise |
| Markdown und Rückfrage | `ui/markdown-view/`, `ui/confirm-dialog/`, `routing/unsaved-changes.guard.ts` | `render-markdown.ts` zeigt eingebettetes HTML als Text und Bilder als Links, damit Nutzertext nichts ausführt und nichts nachlädt. Ja/Nein-Dialog und Wächter gegen Weggehen mit ungespeichertem Text |
| Kartenfläche | `ui/map-canvas/` | Gemeinsames Bauteil von Planeten-, Etappen- und Ortskarte: kachelbasierte, fortschrittsgesteuerte Kartenfläche mit offenem Koordinatensystem (1024×1024-Kacheln, nur freigeschaltete werden geladen), Routenlinien, Ziehen und Zoomen ohne Fremdbibliothek ([ADR-019](decisions/019-panzoom-ohne-bibliothek.md)). Bezugsfläche ist die freigeschaltete Fläche **plus ein Kachelrand Nebel**, beschnitten auf die Gesamtkarte; der Maßstab wird direkt geklemmt — herausgezoomt passt die ganze Fläche hinein, der Startzustand füllt randlos, hinein geht es bis zur nativen Kachelgröße ([ADR-022](decisions/022-kartenausschnitt-und-zoomboden.md)). Gesperrte Kacheln zeigen keine eigenen Elemente mehr — der Nebel ist eine SVG-Schicht in Weltkoordinaten mit einer weichgezeichneten Lochmaske über den freigeschalteten Kacheln, zwei Lagen (Kern/Hof), unter den Knoten und über Kacheln/Routen ([ADR-023](decisions/023-nebel-als-eigene-schicht.md)). Darüber liegt die Randschicht: eine Void-Fläche mit weichgezeichnetem Loch über der Bounding-Box aller Kacheln, sodass die Karte am echten Weltrand weich in die Void-Farbe ausläuft (ADR-023, „Weltrand"). `map-point/` setzt ein beliebiges Kind auf eine Weltposition (Pixel) und hält über `--map-inverse-scale` seine Bildschirmgröße gegen den Zoom. Oben rechts eine Minikarte (Kachelform, Knotenpunkte, Ausschnitt-Rechteck aus `translateX/Y`, reine Anzeige mit `aria-live`-Ansage statt Bedienelement), unter den Zoom-Knöpfen ein Legenden-Dialog mit den vier Sichtbarkeits-Zuständen — beide weichen unter `$map-narrow` |
| Kartenpanel | `ui/map-panel/` | Gemeinsames Info-Panel aller drei Kartenebenen: Tag, Titel, Hinweis, optional Zwischenstand mit Balken (`role="progressbar"`), darunter projizierter Inhalt (z. B. „Weiterspielen"). Aufklapp-Zustand steckt im Bauteil, nicht im Screen; unter `$map-narrow` eine Leiste am unteren statt oberen Rand |
| Bildfläche | `ui/image-slot/` | Bild mit beschriftetem Platzhalter, wenn die Datei fehlt |
| Aufheben und Ablegen | `ui/pick-place/` | Gemeinsame Bedienung für Aufgaben, bei denen etwas irgendwohin gehört: Vermittler (`pick-place.ts`) plus zwei Direktiven für Gegenstand und Ziel. Zwei Wege, eine Auswertung — antippen und antippen (trägt, weil tastaturfähig) oder mit dem Finger ziehen (Zugabe, über Pointer-Ereignisse). Genutzt von `sorting/`, vorgesehen für `ordering/` und `fill_gap/` |
| Aufgaben-Hülle | `ui/task-card/` | Gemeinsame Karte aller Aufgaben-Typen: Aufgaben-Tag, Fortschrittspunkte, Frage mit Vorlese-Knopf (und automatischem Vorlesen), Platz für Aufgabenkörper und Feedback-Leiste. Eingang `fill` (Opt-in, nur Bildsuche): der Körper bekommt die restliche Bühnenhöhe statt sich am Inhalt zu bemessen |
| Galaxiekarte | `ui/galaxy-canvas/` | Planetenkarte als endlose, zur Laufzeit erzeugte Karte auf `<canvas>` ([ADR-025](decisions/025-endlose-galaxiekarte.md)): `galaxy-world.ts` (Hash, Weltgenerator, Spiralpositionen), `galaxy-renderer.ts` (Zeichnung), `galaxy-camera.ts` + `galaxy-gestures.ts` (Kamera, Ziehen mit Schwung, Pinch, Rad), `galaxy-home.ts` (Heimatposition und ob sie außer Sicht ist), `galaxy-palette.ts` (Farben aus Zweck-Tokens), `galaxy-covers.ts` (Weltbilder). Ein: `worlds`, `focusWorldId`, `startZoom`; Aus: `worldChosen`, `homeOffscreenChange`; der Rahmen ruft `flyHome()` und `flyTo(slot)`. Zugängliche Weltenliste neben dem Canvas |
| Spielrahmen | `ui/game-menu/`, `ui/round-button/`, `ui/main-button/`, `ui/stock-bar/`, `ui/note/`, `ui/toast/`, `ui/icon/` | Bausteine des neuen Rahmens ([ADR-049](decisions/049-rahmen-und-weltkleid.md)): Menü mit Wegen und Schaltern als nativer Dialog, Rundknopf, Hauptknopf und Nebenweg, Vorratsleiste, Zettel mit Vorlesen, kurzer Hinweis (`show(text)`), Symbole nach Namen aus `icon-paths.ts`. Menü, Rundknopf und Hauptknopf liegen auf der Galaxie, die übrigen Welt-Screens folgen |
| Neutraler Seitenrahmen | `ui/page-frame/`, `styles/_frame.scss` (`neutral-theme`), `styles/_page.scss` | Anmeldung und Kontoseiten: Zurück oben links, eine rollende Fläche, Zweck-Farben aus den neutralen Rahmenwerten |
| Weltkleid | `services/world-look.service.ts`, `services/world-look.rules.ts` | Liest `look` der Welt in der Route und setzt die `--look-*`-Tokens auf der App-Hülle; die Regeln leiten Schriftfarben und Linien ab |
| Gemeinsame UI | `ui/hud/`, `ui/content-error/`, `ui/speech-bubble/`, `ui/read-aloud-button/` | Kopfleiste auf den Welt-Screens (jeder Screen bindet sie selbst ein): Modus-Umschalter, Ton-Knopf, Profil-Chip mit echtem Avatar/Namen und Menü („Mein Profil“, „Abmelden“); Meldung bei fehlgeschlagener Welt/Ort-Ladung mit Weg zurück; Sprechblasen; runder Knopf „Nochmal vorlesen" |
| Routing | `routing/` | `auth.guard.ts` stellt die Sitzung wieder her und leitet ohne Anmeldung auf `/login`. `profile-loaded.guard.ts` lädt das eigene Profil und öffnet für Spielrouten Spielstand, Statistik und Erfolge. Bei einem Ladefehler bietet `/spielstand-fehler` einen neuen Versuch an. `world-config.resolver.ts` lädt für Welt-Routen die Konfiguration. `session-expired.interceptor.ts` fängt abgelaufene Sitzungen ab. |
| Zentrale Services | `services/game-state.service.ts`, `services/content.service.ts`, `services/progress.service.ts`, `services/progress.rules.ts`, `services/run-store.service.ts`, `services/variation.ts`, `services/variant-history.service.ts`, `services/savegame.service.ts`, `services/achievement.service.ts`, `services/achievement.rules.ts`, `services/statistics.service.ts`, `services/narration.service.ts`, `services/auth.service.ts`, `services/profile.service.ts` | Aktive Welt/Profil-ID/Lernstufe (Profil-ID im Browser-Speicher, überlebt Neuladen), JSON-Content lesen, Fortschritt aus dem Spielstand des Profils + Freischaltregeln als reine Funktionen (ADR-009 löst ADR-006 ab; `ProgressService` trägt seit dem Kachel-Plan auch die Kachel-Freischaltung — `revealedTileIds`/`syncRevealedTiles`, abgeleitet vereinigt mit einer gespeicherten Hochwassermarke, ADR-020), `nodeRevealStates` in `progress.rules.ts` leitet zusätzlich ab, was auf der Karte *sichtbar* ist, unabhängig davon, was *spielbar* ist (ADR-024), der eine angefangene Lauf im Spielstand derselben Welt inkl. Startwert-Vergabe, das Variationssystem als reine Zufallsfunktionen (`seededRandom`, `shuffle`, `selectFromPool`, `generateInteger`, `resolveTemplate`, `satisfiesConstraints` — ADR-016) und die App-Neustart-feste Meidungsliste zuletzt benutzter Pool-Fassungen je Aufgabe, Laden der Spielstände über das Journal, erreichte Erfolge mit demselben Puffer + Auswertung der Content-Bedingungen als reine Funktionen (ADR-010), über alle Läufe wachsende Statistiken mit demselben Puffer, aber als Warteschlange additiver Zuwächse statt eines ersetzenden Stands (Plan Phase 8), Vorlesemodus + Sprachausgabe, angemeldeter Benutzer (Sitzung selbst bleibt im HttpOnly-Cookie), eigenes Spielerprofil (laden, Anzeigenamen und Bild ändern). **`ContentService` ist die einzige Ladestelle für Content** — dort hängt später der Offline-Cache (Meilenstein 6) |
| Content-Typen | `models/` | TypeScript-Abbild des JSON-Schemas (`content.types.ts`), der Ladezustände (`game-state.types.ts`) und der Anmeldung/Profile (`auth.types.ts`) |
| Design-Tokens | `frontend/src/styles/` | `_tokens.scss` (Farben, Schrift, Abstände, Radien, Kartenmaße), `_fonts.scss` und `_motion.scss` (Bildfolgen, die mehrere Komponenten teilen); global über `src/styles.scss` eingebunden |

**Ist-Stand:** gebaut sind bisher `features/main-hub/` (echte Planetenkarte: Weltknoten aus `theme-card/`, Routen, Info-Panel; dazu der eigene Screen `level-select/` mit `difficulty-picker/`), `features/timeline/` (echte Etappenkarte: Inseln, Panel, Legende, Fortschritt-zurücksetzen-Dialog), `features/map/` (echte Ortskarte: Punkte, Routen, Kompassrose), `features/episode/` (Ablauf-Gerüst mit Event Loader, laufbezogener Zielprüfung in `services/mission-result.ts`, gemeinsamer Vergabe in `services/reward.rules.ts` nach [ADR-035](decisions/035-missionsergebnis-und-vergabe.md), Sternenformel in `services/star.rules.ts` und Ergebnis-Screen nach dem letzten Event; löst ausgelagerte Konfigurationen über `config.ref` auf), `features/events/dialog/` (Visual-Novel-Bühne mit zwei Plätzen), `features/events/multiple-choice/` (Quiz mit Weiterraten), `features/events/text-input/` (Texteingabe mit Weiterraten), `features/events/image-search/` (Bildsuche mit Fehlgriff-Zählung, Ziele auch per Tastatur erreichbar), `features/events/word-match/` (Wort-Bild-Paare: Bilder links, gemischte Wortkarten rechts, Zuordnung per zwei Tipps — die Wörter werden nie vorgelesen), `features/events/sorting/` (Gegenstände in zwei bis vier Körbe einsortieren, Antippen und Ziehen über `ui/pick-place/`; `show_count` macht die Gegenstandsliste zum Vorrat, aus dem pro Durchgang gezogen wird), `features/events/number-line/` (Zahlenstrahl mit sichtbaren Feldern — kein freies Ziehen, jedes Feld ein eigener Knopf und damit tastaturbedienbar), `features/events/reward/` (merkt die Karte für den erfolgreichen Abschluss vor), `features/events/pokemon-catch/` (Pokéball-Wurf, unbewertet — Bühne mit gezogenem Ziel und Ball, Wurfmechanik folgt in Phase 2 des Plans), `features/result/` (Sterne, drei Statistik-Karten — zwei aus dem laufenden Lauf, eine als über alle Läufe gewachsene Weltsumme aus `StatisticsService` —, Erfolgs-Pillen für neu freigeschaltete Erfolge — bestätigte Zuwächse einschließlich Karten), `ui/map-canvas/`, `ui/image-slot/`, `ui/task-card/`, `ui/pick-place/`, `ui/map-panel/`, `ui/hud/` (inkl. Modus-Umschalter, Ton-Knopf und echter Profil-Chip mit Menü), `ui/content-error/`, `ui/read-aloud-button/`, `services/narration.service.ts`, `features/auth/` (Anmeldebildschirm, `services/auth.service.ts`, `routing/auth.guard.ts`, `routing/session-expired.interceptor.ts`), `features/profile/` (Mein Profil, `services/profile.service.ts`, `routing/profile-loaded.guard.ts`), `ui/avatar-picker/`, `routing/`, `services/`, `models/` und `styles/`. Alle übrigen Zeilen sind Soll-Zustand für spätere Meilensteine.

### Routen (Frontend)

| Adresse | Screen |
|---|---|
| `login` | Anmeldebildschirm (`features/auth/login.ts`), ohne Wächter |
| `profile` | Mein Profil (`features/profile/my-profile.ts`), mit Sitzung und eigenem Profil |
| `users` | Nutzerverwaltung (`features/users/`), `adminGuard` leitet Konten ohne Betreiberrecht in die Galaxie um |
| `concepts`, `concepts/:id` | Spielkonzepte; `concepts/new` ist ein noch nicht gespeichertes Konzept |
| `guides`, `guides/:slug` | Leitfäden |
| `guide-proposals`, `guide-proposals/:proposalId` | Offene Vorschläge, `adminGuard` |
| `profiles` | Alte Adresse, leitet in die Galaxie um |
| `account` | Alte Adresse, leitet auf `/profile` um |
| `spielstand-fehler` | Ladefehler mit neuem Versuch und Abmeldung (`features/profile/profile-load-error.ts`), nur `authGuard` |
| `probe` | Probestück (`features/probe/`), nur `authGuard`; `?messen=1` zeigt die Bildrate |
| `draft-preview/:token` | Einstieg der Entwurfsvorschau (`features/draft-preview/`), nur `authGuard`; setzt den Vorschau-Modus (`services/draft-preview.service.ts`) und springt auf Karte oder Mission |
| `` (leer) | Planetenkarte (`features/main-hub/`) |
| `theme/:themeId/level` | Lernstufen-Auswahl (`features/main-hub/level-select/`) |
| `theme/:themeId/timeline` | Etappenkarte (`features/timeline/`) |
| `theme/:themeId/map/:mapId` | Ortskarte (`features/map/`) |
| `theme/:themeId/episode/:episodeId` | Episode, spielt die Eventliste ab (`features/episode/`) |

Die Galaxie und die Welt-Routen verlangen `authGuard` und `profileLoadedGuard`. Die Welt-Routen laden zusätzlich die Welt-Konfiguration über `worldConfigResolver`. Der Profilwächter leitet auf die Lernstufen-Auswahl um, wenn der Welt eine aktive Stufe fehlt.

## Backend (`backend/src/`)

Struktur übernommen aus promptigofant (gleiches Muster, eigenes Repo):

| Ordner | Zweck |
|---|---|
| `Controllers/` | HTTP-Endpunkte (Content-API, User-API, Savegame-API) |
| `OAuth/`, `Auth/` | Autorenrouten, Clientregistrierung, Rechteauswahl, Zugriff, Rate-Limit und Audit. `Controllers/AccountController.php` nutzt `OAuth/Connections.php` für Liste und Widerruf per Spielersitzung. |
| `Mcp/` | Streamable HTTP, Autorenwerkzeuge und Engine-Auskunft einschließlich Mediengrenzen |
| `Authoring/Drafts.php`, `DraftBatch.php`, `DraftReader.php`, `DefinitionSchema.php` | Entwürfe auf leerer oder veröffentlichter Basis, revisionsgebundene Inhaltsänderungen, Leseansicht und Validierung gegen die versionierten Schemata |
| `Authoring/AssetUploads.php`, `AssetImport.php`, `AssetValidator.php`, `SvgGeometry.php`, `GlbStats.php` | Einmal-Upload, HTTPS-Import, Kontoquote und Medienprüfung zwischen `storage/quarantine/` und `storage/drafts/` |
| `Authoring/Jobs.php`, `Scene/Generators.php` | Auftrags-Queue für Bild, Sprache und Gebäude einschließlich Leihfrist, Konto- und Gesamtquote. Generatoren mit Eingabeprüfung und Cache für GLB-Builds |
| `Services/` | `ContentService` prüft den Zugriff auf Release und Katalog, `ContentReader` löst Manifest, Welt, Mission, Event und Medium einmalig aus einer `ContentSource` auf (`ReleaseSource` für Releases, `PackageSource` für Vorschaupakete), `ContentFileService` liefert Medien, Profilbilder und Engine-Ansagen nach Sitzungsprüfung. `AuthService` prüft Konto und Token. |
| `Controllers/UserAdminController.php`, `AccountController.php`, `ProfileController.php`, `Services/AvatarStorage.php` | Betreiber verwalten Konten, Nutzer ändern E-Mail, Passwort und Profil. Eigene Bilder liegen geschützt in `storage/avatars/`. [Kontenmodell](decisions/046-ein-nutzer-ist-ein-spieler.md) |
| `Documents/`, `Mcp/DocumentTools.php`, `Controllers/ConceptController.php`, `GuideController.php` | Spielkonzepte mit Versionen und Dateien (`storage/concepts/`), geschrieben per MCP und im Browser. Leitfäden mit Verlauf: Vorschläge per MCP, Freigabe und direkte Änderung nur durch Betreiber im Browser, Startfassung in Migration 041. [Dokumente der Autorenebene](decisions/048-konzepte-und-leitfaeden-als-dokumente.md) |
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

`data/_authoring/schemas/v2/referenzmissionen.json` enthält die drei Referenzmissionen (Fantasienamen, Rechenschatz, Farbenlabor) samt Welt, Karte und Pools als `operations` für `apply_changes`. Sie dürfen nur Content und Mechaniken nutzen, die `get_schema(type, 2)` beschreibt.

`frontend/src/app/services/award.rules.ts` vergleicht jede vorgemerkte Karte oder jedes Paket mit den Vergabestellen, die `ContentReader::economy` je Mission ausliefert, und wählt Vergaben aus einer freigegebenen Auswahl (`choice`). `EpisodeRun.offerAward` sichert die Wahl vor der Anzeige im Schrittzustand, `features/events/reward/` zeigt sie mit Name und Bild aus `rules.labels` (`catalog.rules.ts`). `backend/src/Authoring/AwardRules.php` prüft Karten, Pakete und Grenzen der Auswahl in `DraftGraph` und `MissionFlow`. Siehe [ADR-039](decisions/039-durchrechnung-und-vergabestellen.md) und [ADR-040](decisions/040-dynamische-vergaben-und-bildebenen.md).

Für Runden prüft `backend/src/Authoring/RoundRules.php` den Abschnitt und die Auslöser. `features/episode/rounds.ts` berechnet Übergänge und Aufgabenzahl. `EpisodeRun` sichert Rundenwechsel, Eingaben und Enthüllungen über das Journal. `features/events/data-step/presentation.ts` löst die beiden Seiten für sichtbare Ziehungen und `reveal` auf, auch den Bildstapel `layered_image` (`layers`, geordnet nach `z_index` und Listenreihenfolge, Maße in Prozent der Bezugsfläche). `RoundRules::LAYER_ROLES` und `DataFlow` prüfen seine Medienrollen.

## Projektstamm

| Datei / Ordner | Zweck |
|---|---|
| `tools/worker/` | Lokaler Node-Worker für Bild, Sprache und Gebäude. Gemeinsame Queue in `backend/src/Authoring/Jobs.php`. Einzeilige Vertonung über `data/_authoring/voice-tools/generate_line.py`. |
| `backend/src/Scene/` | Generatorkatalog, Budget und Manifestprüfung. Parameter in `data/_authoring/schemas/v1/generators/`, GLB-Erzeugung in `tools/worker/generators/`, isolierte Vorschau in `tools/m0/scene/`. |
| `tools/m2/probes/` | Proben gegen questoria.info mit dem JS-MCP-SDK: Anmeldung für die Abnahmekonten (`login.mjs`), Strato-Grenzen, Abnahme- und Sicherheitsliste (`acceptance.mjs`), Aufträge und Gebäude (`jobs.mjs`), Entfernen der Probewelten (`probewelten-loeschen.sql`). Zustand und Tokens liegen in einem Ordner außerhalb des Repos. |
| `tools/platformer/` | `probe.cjs` rechnet Sprungweiten, Steuerung, Items und Kräfte nach und sucht jeden Abschnitt des Probestücks ab: was ist mit welcher Kraft erreichbar, was ohne sie nicht (`explore.cjs`). `rules.cjs` bündelt dafür die Regeln aus dem Frontend |
| `tools/m3/`, `data/_authoring/examples/m3/` | Beispielwelten Signalhafen und Wolkengarten samt Beitrag und Folgerelease als MCP-Eingaben (`examples/m3/*.json`, Anleitung und Salden in dessen README). `run.sh` baut sie über die Werkzeugschicht in der Wegwerf-Datenbank und spielt sie mit den Browser-Regeln durch (`probe.ts`, gebündelt durch `build.cjs`, Angular ersetzen `ng-stub.ts` und `journal-stub.ts`). Zwischenstände liegen in `M3_WORK`, nie im Repo. |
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
| `data/themes/<theme_id>/world_config.json` | Lernstufen, Etappenkarte, Ortskarten mit Node-Koordinaten, Erfolgs-Katalog (`achievements[]`, ADR-010) |
| `data/themes/<theme_id>/cards.json` | Kartenformat + alle Sammelkarten der Welt |
| `data/themes/<theme_id>/episodes/` | Eine Episode je Datei: Hintergrund + Eventliste (Dialoge inline) |
| `data/themes/<theme_id>/events/` | Ausgelagerte Event-Konfigurationen, eine Variante pro Lernstufe |
| `data/themes/<theme_id>/{maps,backgrounds,sprites,audio,cards,answers,achievements}/` | Assets, siehe `data/_authoring/ASSET_REQUIREMENTS.md` |

Vollständiges Content-Schema (verbindlich): `data/_authoring/JSON_SCHEMA_REFERENCE.md`.
Visuelles Zielbild dazu: `docs/design/README.md`.
