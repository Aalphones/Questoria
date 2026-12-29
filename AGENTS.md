# Questoria — Agenten-Hub

Allgemeine Spiele- und Creator-Plattform mit gemeinsamer Galaxie: Creator bauen Welten per MCP, Spieler spielen sie im Browser; Lernen ist eine optionale Mechanik, keine Zielgruppe ([ADR-026](docs/decisions/026-produktmodell-creator-plattform.md)). Voller Kontext: [docs/PROJECT.md](docs/PROJECT.md).

🚧 Aktive Arbeit → [STATE.md](STATE.md)

**Git:** immer direkt auf `master` committen — keine Branches, keine Arbeitsbäume, auch nicht für Plan-Phasen ([commits.md](docs/conventions/commits.md)).

## Der Architekturschnitt in vier Zeilen

Eine generische Spiel-Engine im Browser plus austauschbare Content-Pakete
([ADR-004](docs/decisions/004-event-engine.md)):

- **Das Frontend ist das Spiel.** Story-Ablauf, Event Engine, Dialogfluss,
  Quests, Inventar, Auslöser, Story-Merker, Erfolge, Ton, Animation, alle Regeln.
- **Das Backend interpretiert kein Gameplay.** Es liefert Event-Konfigurationen, Episoden, Welten, Assets, Lokalisierungen, speichert Nutzer und Spielstände und trägt die Autorenebene per MCP, über die Entwürfe zu Releases werden ([ADR-027](docs/decisions/027-autorenebene-php-mcp-auf-strato.md), [ADR-030](docs/decisions/030-release-schnitt.md)).
- **Eine Episode ist eine Eventliste.** Dialog ist ein Eventtyp wie jeder
  andere — es gibt genau einen Ablaufmechanismus.
- **Neue Mechaniken entstehen aus Eventtyp + Komponente + Content**, nie aus
  Backend-Code (Critical Rule 8).

## Stack

| Layer | Wahl |
|---|---|
| Frontend | Angular v20+, Standalone Components, Signals |
| 3D-Renderer | Babylon.js auf WebGL2 ([ADR-032](docs/decisions/032-renderer-licht-und-25d.md)) |
| Backend | PHP 8.5, kein Framework — FastRoute + JWT + phpdotenv + monolog + respect/validation |
| Datenbank | MySQL/MariaDB |
| Content | Ab M1 Entwürfe und unveränderliche Releases in MySQL plus Dateiablage außerhalb des Webroots, geschrieben über MCP ([ADR-030](docs/decisions/030-release-schnitt.md)); `data/themes/` ist Altbestand |
| Hosting | Shared Hosting ohne Kommandozeilenzugang — lokal bauen, per `deploy.cmd` hochladen, aus PowerShell mit `cmd /c ".\deploy.cmd < NUL"` (ohne `.\` findet `cmd` die Datei hier nicht) ([ADR-002](docs/decisions/002-php-stack-und-betrieb.md)) |

## Conventions-Index

| Thema | Datei |
|---|---|
| Angular | [docs/conventions/angular.md](docs/conventions/angular.md) |
| TypeScript | [docs/conventions/typescript.md](docs/conventions/typescript.md) |
| CSS / Styling | [docs/conventions/css.md](docs/conventions/css.md) |
| PHP | [docs/conventions/php.md](docs/conventions/php.md) |
| Commits | [docs/conventions/commits.md](docs/conventions/commits.md) |
| Linting | [docs/conventions/linting.md](docs/conventions/linting.md) |
| Testing | [docs/conventions/testing.md](docs/conventions/testing.md) |

## Doc-Index

| Datei | Inhalt |
|---|---|
| [docs/PROJECT.md](docs/PROJECT.md) | Ziel, Scope, Nicht-Ziele, Constraints, Meilensteine |
| [docs/glossary.md](docs/glossary.md) | Gemeinsames Vokabular (Themenwelt, Lernstufe, Event, Event Engine, ...) |
| [docs/code-map.md](docs/code-map.md) | Feature → Ordner, Namensschema über alle Layer |
| [docs/design/](docs/design/) | Visuelles Zielbild: Design-Tokens, alle Screens, lauffähiger Prototyp |
| [docs/decisions/](docs/decisions/) | Architektur-Entscheidungen (ADRs) |
| [docs/planning/](docs/planning/) | Aktive Pläne (Git-Dateien, kein Manager-Tracker für dieses Solo-Projekt) |
| [docs/archive/](docs/archive/) | Abgeschlossene Pläne + Ursprungskonzept |
| [docs/knowledge/INDEX.md](docs/knowledge/INDEX.md) | Projekt-Wissenskatalog |
| [docs/operations/](docs/operations/) | Betrieb mit [Sichern und Wiederherstellen](docs/operations/backup.md) sowie [Moderation](docs/operations/moderation.md) |
| `data/_authoring/README.md` | Content-Authoring-Toolkit: JSON-Schema, LLM-Prompt, Asset-Vorgaben, Bild-Prompts |
| [data/_authoring/CLIENTS.md](data/_authoring/CLIENTS.md) | OAuth-Verbindung, Rechte und Medienwege für ChatGPT, claude.ai, Codex CLI und Claude Code |
| [tools/worker/README.md](tools/worker/README.md) | Desktop-Worker für Bild-, Sprach- und Gebäudegenerierung über Aufträge |
| `tools/browser/` | Browser-Proben ohne eigenes Treiberskript: `node tools/browser/shot.cjs <route ohne /> <ziel.png> --size 390x844 --mobile` fotografiert das gebaute Frontend; längere Läufe nutzen `serve`, `withBrowser` und `openPage` aus `lib.cjs`. Einmalig `npm ci` im Ordner |

## Content-Repository

Der Gesamtdeploy mit gesetztem `MCP_ISSUER=https://questoria.info` aktiviert die Autorenwerkzeuge unter `https://questoria.info/mcp`. Autoren legen per MCP Weltkanon, Gebiete und Missionen an, laden Medien hoch oder beauftragen den lokalen [Worker](tools/worker/README.md), prüfen den Entwurf in der Spielvorschau und reichen seine Revision mit `submit_for_review` ein. Mit jeweils ausdrücklich erteilten Rechten können Eigentümer Releases aktivieren, zurückrollen, privat teilen, für die Community freigeben und Beiträge übernehmen. Verbinden können sich nur Betreiber und Autoren, Spielerkonten spielen nur ([ADR-054](docs/decisions/054-drei-rollen-und-alles-per-mcp.md)). Der Betreiber setzt Rolle und Rechte je Konto auf der Seite „Nutzer“, Verbindungen lassen sich auf der Kontoseite „Verbundene Apps“ einschränken und trennen. Der [Ablauf im Toolkit](data/_authoring/README.md#eine-welt-auf-questoriainfo-bauen) beschreibt die Werkzeuge. Export und Vorschau-Import bleiben lokal. Deploys laufen ohne vorherige Sicherung, auch mit Migrationen; `deploy.cmd backup` nur, wenn Sascha es verlangt.

Die Galaxie liest aktive zugängliche Releases über `GET /api/content/themes`. Welt, Manifest, Episode und Event verlangen `release_id`. Medien unter `/content/worlds/{world_id}/{release_id}/{asset_id}` erfordern dieselbe Berechtigung. Lokale Vorschau und Betrieb siehe [Backend](backend/README.md). Kein Deploy synchronisiert Welten.

Profilbilder unter `data/avatars/` bleiben als Drive-Verknüpfung außerhalb von Git. Nur `deploy.cmd avatars` überträgt sie separat. Die sitzungsgeschützte URL `/content/avatars/{datei}` und die Auswahl in `AVAILABLE_AVATARS` bleiben erhalten. Niemals ins öffentliche Frontend legen.

Bei Änderungen am Content-Format das Toolkit unter `data/_authoring/` im selben Commit nachziehen.

## Assets aus freien Vorlagen

Figuren, Zubehör, Waffen, Animationen, Gebäude und Level-Bausteine entstehen aus freien Vorlagen, die angepasst werden. Von Grund auf wird nur gebaut, was keine Vorlage hergibt. Zwei Schritte:

1. **Recherche**, auch aus einem per MCP verbundenen Client: je Treffer Quell-Link, Urheber, Lizenz, nötige Änderungen und Zielformat festhalten. Heruntergeladen wird hier nichts.
2. **Anpassung** in einer Station mit lokalen Werkzeugen (Blender, ComfyUI): Vorlage laden, umarbeiten, als Medium ablegen. Fertig angepasste Stücke samt bearbeitbarer `.blend`-Datei kommen nach `Meine Ablage/U105_Questoria/asset-bibliothek/eigene/`, damit andere Agenten sie finden; Ablageregeln in der Bibliothek des Verwalters unter `_vault/spiel-assets/`.

Nur kostenlose Vorlagen, keine gekauften Pakete oder Abos. Erlaubt sind CC0-1.0 und CC-BY-4.0; andere Lizenzen erst nach Saschas Freigabe. Am Medium nennt `origin` Paket, Urheber und Quell-Link, `license` die Lizenz. Je Welt möglichst wenige Paketfamilien, damit der Stil zusammenhält. Vor der Suche den Leitfaden mit `get_guide("asset-quellen")` lesen und neue geprüfte Quellen mit `propose_guide_change` vorschlagen. Die lokale Ablage und der Weg ohne Verbindung stehen in [ASSET_SOURCES.md](data/_authoring/ASSET_SOURCES.md).

## Charaktere mit Blender

3D-Charaktere (Modell, Skelett, Bewegungen, gerenderte Bilder) entstehen in einer eigenen Station mit Opus oder Astra, nicht nebenbei in einer anderen Sitzung, außer Sascha verlangt es im Chat. Astra 6.3 ist mit Blender besonders gut. Ausgangsstand für Romy: [Probestück Phase 4](docs/archive/2026-12/2026-12-22_probestueck/phase-4-ausstattung.md), Abschnitt „3D-Test“.

## Bilder kannst du selbst erzeugen

Hintergründe, Sprites, Karten und Sammelkarten entstehen lokal in ComfyUI — ein Agent steuert das über den MCP-Server `comfy` selbst, ohne dass jemand klicken muss. Voraussetzung: Comfy Desktop läuft (`http://127.0.0.1:8188`). Ein Hintergrund in 1920×1080 dauert rund zwei Minuten.

Zwei Skills tragen das Handwerk: `krea2-bilder` für Hintergründe, Karten, Sammelkarten und Bildantworten, `flux2-bilder` für Charakter-Sprites, Referenzbild-gestützte Motive und Bildbearbeitung. Beide laden bei Bedarf die Vorlagen aus `data/_authoring/image-prompts/`; die Bedienung samt bekannter Fallen steht in `data/_authoring/image-prompts/GENERATING.md`, die Zielformate in `data/_authoring/ASSET_REQUIREMENTS.md`. Stadtbilder und Ruinen folgen `data/_authoring/image-prompts/CITY.md`; eine vollständige Welt mit allem liegt unter `data/_authoring/examples/laternenhof/`.

## Musik und Geräusche kannst du selbst erzeugen

Für alle Spiele entstehen Musik, Lieder und Geräusche lokal in ComfyUI mit ACE-Step 1.5 und Stable Audio 3 — Skill `audio-erzeugen`. Archive und Online-Dienste nur, wenn lokal nichts Brauchbares entsteht oder Sascha es verlangt. Jede Probe hört Sascha, bevor sie eingebaut wird. Gesprochene Sprache bleibt beim Skill `vertonung`.

## Critical Rules

1. **Die Spieler-API ist für Content read-only** — geschrieben wird Content ausschließlich über die Autorenebene per MCP, einen ausdrücklich getrennten Schreibweg mit eigener OAuth-Anmeldung, Scopes und Besitzprüfung; ein Spieler-Cookie öffnet ihn nie, und freigegebene Releases ändern sich nie ([ADR-027](docs/decisions/027-autorenebene-php-mcp-auf-strato.md), [ADR-030](docs/decisions/030-release-schnitt.md)). Lernergebnisse, die der Browser speichert, sind kein Content ([ADR-067](docs/decisions/067-lernprotokoll-und-aufgabensaetze.md)).
2. **Eventtyp, `difficulty_level` und `rarity` sind geschlossene, dokumentierte Wertemengen** — ein Eventtyp kommt erst in die Tabelle in `data/_authoring/JSON_SCHEMA_REFERENCE.md` Abschnitt 5.0, **wenn seine Angular-Komponente existiert**. Sonst referenziert generierter Content Events, die es nicht gibt.
3. **Dialoge haben zwei Bühnenplätze (`left`/`right`), keine Koordinaten** — das ist eine bewusste Vereinfachung, kein Provisorium, das später "richtig" gebaut wird. Die Regel gilt nur für Dialoge; 3D-Szenen haben einen eigenen Koordinatenvertrag (rechtshändig, Y oben, Meter).
4. **Fortschritt gehört nie ins Content** — was ein Spieler geschafft, gesammelt oder eingestellt hat, liegt im Spielstand in der Datenbank. Kein `status`, `stars`, `earned` in einer JSON-Datei.
5. **Die Engine erzeugt keine Sammelkarten** — sie zeigt fertige Kartenbilder, schaltet sie frei und druckt sie. Ein Kartengenerator ist ausdrücklich kein Teil dieses Projekts.
6. **Kein öffentlich erreichbarer Zugang ohne Login, und Login allein öffnet keine Welt** — der Betrieb ist auf einen privaten Nutzerkreis beschränkt, siehe `docs/PROJECT.md` → Constraints. Das ist eine Deploy-Bedingung, kein Feature-Wunsch. Katalog, Content, Manifeste, Bilder und Töne prüfen Sitzung **und** Zugriff auf Welt und Release; was sich nicht beantworten lässt, wird abgelehnt ([ADR-008](docs/decisions/008-zugang-und-sitzung.md), [ADR-029](docs/decisions/029-geschuetzte-auslieferung.md)). Betreiber dürfen aktive veröffentlichte Welten auch ohne Freigabe und bei Weltsperre lesen und spielen. Die Prüfung von Welt, Status und Release bleibt Pflicht. Das Betreiberrecht gewährt keinen Zugriff auf fremde Entwürfe, privaten Kanon oder Schreibvorgänge ([ADR-046](docs/decisions/046-ein-nutzer-ist-ein-spieler.md)). Betreiber ist, wer in `OPERATOR_USER_IDS` steht, Autor oder Spieler steht am Konto. Welche MCP-Rechte daraus folgen, berechnet nur `Scopes::allowed`; Spieler bekommen keines ([ADR-054](docs/decisions/054-drei-rollen-und-alles-per-mcp.md)).
7. **Die Lage von Kapiteln und Knoten berechnet das Spiel** — Kartenkoordinaten im Content (`x`, `y`) sind Prozentwerte ohne Wirkung auf die Anzeige; kein Bildschirm, Bild oder Autorenschritt richtet sich nach ihnen. 3D-Szenen rechnen in Metern, rechtshändig, Y oben.
8. **Neue Gameplay-Features brauchen keine neuen REST-Endpunkte** — eine neue Mechanik ist ein neuer Eventtyp plus Angular-Komponente plus Content. Wer für ein Spielfeature Backend-Code schreiben will, hat den Schnitt falsch gelegt ([ADR-004](docs/decisions/004-event-engine.md)). Reine Speicher- und Leserouten wie das Lernprotokoll werten kein Spiel aus und zählen nicht dazu ([ADR-067](docs/decisions/067-lernprotokoll-und-aufgabensaetze.md)).
9. **Jede Welt legt ihren Bildstil fest, bevor das erste Bild entsteht** — als `art_style` in `world_config.json`, ein englischer Satz, der wörtlich in jeden Bild-Prompt kopiert wird. Eine Welt braucht 30 bis 60 Bilddateien; ohne festgeschriebenen Stilsatz bekommt sie ebenso viele Handschriften, und das fällt erst bei Datei vierzig auf. Der Satz ist Pflichtfeld im Schema und Teil des Welt-Bauprompts — wer eine Welt anlegt und ihn weglässt, hat die Welt nicht fertig angelegt. Die Pflicht bleibt, wenn Welten über MCP entstehen; später wird aus dem Satz ein Stilprofil der Welt.
10. **Kein `@switch` über Eventtypen im Ablauf-Gerüst** — der Event Loader wählt die Komponente über `ngComponentOutlet` und eine Typ-Tabelle. Ein Sonderfall im Gerüst nimmt der Engine genau die Eigenschaft, für die sie gebaut ist.
11. **Jede Welt wird über Galaxie, Kapitelauswahl und Kapitelpfad betreten** ([ADR-057](docs/decisions/057-drei-ebenen-galaxie-kapitel-pfad.md), Gestaltung in [ebenen.md](docs/design/ebenen.md), Bildvorlagen in [WORLD_SCREENS.md](data/_authoring/image-prompts/WORLD_SCREENS.md)). Pflicht je Welt: Weltinsel, Logo, Beschreibung mit Aufnahme, je Kapitel ein Hochformatbild und mindestens drei Hauptmissionen mit Knotenbild, die letzte als `boss`, mindestens eine Truhe.
