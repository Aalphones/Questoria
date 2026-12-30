# Questoria — Kontext

## Ziel & Vision

Questoria ist eine **allgemeine Spiele- und Creator-Plattform mit einer gemeinsamen Galaxie** ([ADR-026](decisions/026-produktmodell-creator-plattform.md)). Creator bauen Welten über einen MCP-Client (Claude, ChatGPT, Codex oder einen eigenen Agenten), veröffentlichen sie und erweitern sie fortlaufend; Spieler entdecken die Welten in der Galaxie und spielen sie im Browser. Andere Creator können Änderungen vorschlagen, die nur mit Zustimmung des Welt-Owners übernommen werden.

Es gibt keine vorgeschriebene Zielgruppe. Lernen ist eine optionale Mechanik wie jede andere — Lernstufen und Vorlesemodus bleiben als Fähigkeiten erhalten, sind aber keine Produktvorgabe. Welt, Geschichte und Spielspaß bestimmen die Inhalte. Lernprofile und angepasste Schwierigkeit werden eine eigene Ausbaulinie, die eine Welt nutzen kann und nicht muss ([ADR-056](decisions/056-lernen-als-eigene-ausbaulinie.md)).

Über dieselbe MCP-Verbindung wird Questoria auch weiterentwickelt und verwaltet: Vorschläge, Aufträge, Freigaben und Nutzer. Wer was darf, hängt an den drei Rollen Betreiber, Autor und Spieler ([ADR-054](decisions/054-drei-rollen-und-alles-per-mcp.md), [ADR-055](decisions/055-eine-auftragswarteschlange.md); gebaut mit der [Entwicklungssteuerung](archive/2026-12/2026-12-25_entwicklungssteuerung/README.md)).

Die Galaxie führt je nach [Welttyp](../data/_authoring/JSON_SCHEMA_REFERENCE.md#drei-welttypen-schema-2) zur Kapitelauswahl eines Abenteuers, zum Helden-Hub einer RPG-Kampagne oder direkt in ein Einzelspiel. Bei fehlender Typangabe gilt Abenteuer. Abenteuer und Kampagnen gliedern sich in Gebiete und Missionen. Eine Mission ist eine **Eventliste**. Einzelspiele bestehen aus wiederholbaren Partien ohne Kapitel und Missionen. Belohnungen aus Missionen oder Partien unterstützen den Ausbau der gemeinsamen Stadt.

**Der Leitsatz:** Questoria liefert Technik, Mechaniken, Spielregeln und Schnittstellen; Creator liefern über MCP Inhalte und Assets. Die Engine im Browser implementiert sämtliche Spielmechaniken, das Backend liefert Daten, speichert Spielstände und trägt die Autorenebene. Neue Welten und Missionen entstehen durch Content, nicht durch Backend-Logik ([ADR-004](decisions/004-event-engine.md)); eine neue Mechanik ist ein neuer Eventtyp plus Komponente.

Vollständiges Zielbild, Verträge und Roadmap: [Masterplan](planning/QUESTORIA_2_MASTERPLAN.md).

## Was steht (Stand M4 des alten Fahrplans)

Die Bausteine aus dem ersten Ausbau bleiben als Code erhalten:

- Game-Player: Planetenkarte (endlose Galaxie) → Etappenkarte → Ortskarte → Episode als Eventablauf
- **Event Engine:** ein Ablaufmechanismus für alles Spielbare. Der Event Loader wählt pro Event über `ngComponentOutlet` die passende Komponente; das Repertoire ist offen.
- Dialog als Eventtyp inklusive Audio, zwei feste Bühnenplätze `left`/`right`
- Vorlesemodus („Bilder & Vorlesen“ / „Selbst lesen“), Lernstufen-Filterung, Sammelkarten mit Trophäenhalle und Druckbogen
- Nutzerverwaltung: Anmeldung mit Name oder E-Mail und einem Profil je Nutzer. Unter „Mein Profil“ ändern Nutzer Anzeigename, Bild, E-Mail und Passwort und verwalten verbundene Apps. Neue Konten legt der Betreiber an ([ADR-046](decisions/046-ein-nutzer-ist-ein-spieler.md), [erster Zugang](knowledge/erster-account.md)).
- Spielstände: Speichern, Laden, Fortschritt, Erfolge, Statistiken
- Einheitliches Design-System nach [docs/design/](design/)

Bestandswelten, der Content-Deploy per `deploy.cmd content` und alte Spielstände haben seit 15.12.2026 keinen Bestandsschutz ([ADR-026](decisions/026-produktmodell-creator-plattform.md)).

## Nicht-Ziele

- Kein ausführbarer Code aus Content — kein JavaScript, HTML, Shader oder Skript von Creatorn; neue Mechaniken kommen als geprüfter Plattformcode
- Kein visueller Level-Editor als Voraussetzung; Welten entstehen über MCP
- Keine Zielgruppen- oder Lernvorgabe für Welten
- Kein Echtzeit-Mehrspieler, keine öffentliche Chat- oder Nachrichtenfunktion, kein Marktplatz, keine Echtgeldmechanik
- Keine manipulativen Rückkehrzwänge: kein Verlust bei Abwesenheit, keine Streak-Strafen, keine Wartezwänge
- **Kein Sammelkarten-Generator.** Questoria zeigt und druckt fertige Kartenbilder, es erzeugt keine.
- Keine Bild-, Ton- oder Szenenerzeugung auf dem Server — Erzeugung läuft lokal über eine Auftrags-Queue ([ADR-027](decisions/027-autorenebene-php-mcp-auf-strato.md))

## Stack

| Layer | Wahl | Begründung |
|---|---|---|
| Frontend | Angular v20+, Standalone Components, Signals | **Trägt die vollständige Spiel-Engine**: Story-Ablauf, Event Engine, Dialogfluss, Quests, Inventar, Auslöser, Story-Merker, Erfolge, Ton, Animation, alle Spielregeln. Babylon.js ist der 3D-Renderer ([ADR-032](decisions/032-renderer-licht-und-25d.md)). |
| Backend | PHP 8.5, kein Framework | Shared-Hosting-kompatibel. **Interpretiert kein Gameplay** — liefert Welten, Episoden, Event-Konfigurationen, Assets, speichert Nutzer, Profile, Spielstände und trägt die Autorenebene per MCP mit OAuth ([ADR-027](decisions/027-autorenebene-php-mcp-auf-strato.md)) |
| Backend-Libs | FastRoute (Routing), firebase/php-jwt (Auth), vlucas/phpdotenv, monolog, respect/validation | Übernommen aus dem Schwesterprojekt promptigofant; der MCP- und OAuth-Kern kommt aus Garage |
| Datenbank | MySQL/MariaDB | Accounts, Profile, Spielstände, Statistiken und ab M1 die einzige Rechte-Wahrheit: Welten, Owner, Freigaben, Entwürfe, Releases, Aufträge ([ADR-028](decisions/028-besitz-rechte-und-beitraege.md)) |
| Content | Ab M1 Entwürfe und unveränderliche Releases, geschrieben über MCP, abgelegt außerhalb des Webroots | Atomarer Release-Zeiger je Welt, Rollback, Cache-Schlüssel mit Release-ID ([ADR-030](decisions/030-release-schnitt.md)) |
| Hosting | Strato Shared Hosting: PHP 8.5, MySQL, Apache, HTTPS — **kein Kommandozeilenzugang** | Code lokal bauen, per `deploy.cmd` hochladen; Welten kommen unabhängig vom Code-Deploy über MCP |
| Domain | `questoria.info` — API darunter unter `/api` | |

## Constraints

- **Neue Gameplay-Features dürfen keine neuen REST-Endpunkte brauchen.** Eine neue Mechanik entsteht aus einem neuen Eventtyp, einer neuen Angular-Komponente und neuen Event-Konfigurationen im Content. Braucht ein Feature Backend-Code, ist der Schnitt falsch — nicht das Backend zu klein ([ADR-004](decisions/004-event-engine.md)). Die Autorenebene per MCP ist Infrastruktur für Content, keine Spielmechanik.
- **Die Spieler-API ist für Content read-only.** Geschrieben wird nur über die Autorenebene mit eigener Anmeldung; freigegebene Releases ändern sich nie ([ADR-027](decisions/027-autorenebene-php-mcp-auf-strato.md), [ADR-030](decisions/030-release-schnitt.md)).
- **Rechte kommen aus dem Objekt, nie aus dem Aufruf.** Jeder Zugriff wird serverseitig aus Besitz oder Freigabe entschieden; ein Owner sieht nie fremde Spielstände ([ADR-028](decisions/028-besitz-rechte-und-beitraege.md)).
- Ein-Personen-Projekt (privat/solo) — wenig Prozess-Overhead, direkt auf dem Default-Branch
- Shared Hosting: keine Container-Infrastruktur, keine Hintergrundprozesse auf dem Server; rechenintensive Worker laufen lokal beim Betreiber
- **Geschlossener Betrieb — privater Nutzerkreis bis zu einer eigenen Go-Entscheidung** (Masterplan § 5.8). Daraus folgt verbindlich: kein erreichbarer Zugang ohne Login, keine offene Registrierung, keine Suchmaschinen-Indexierung, keine Weitergabe von Inhalten nach außen. Eine gültige Sitzung allein öffnet keine Welt; Auslieferung prüft zusätzlich den Zugriff auf Welt und Release ([ADR-029](decisions/029-geschuetzte-auslieferung.md)). Vor einer Öffnung sind Kapazität, Moderation, Rechte- und Datenschutzpflichten und das Accountmodell gesondert zu prüfen. 🟡 Ein Login allein macht die Nutzung geschützter Fandom-Welten nicht zulässig — entscheidend ist, dass der Nutzerkreis tatsächlich privat bleibt. Sobald Accounts an Fremde vergeben werden, ist es öffentlich, Passwort hin oder her; dann braucht jede veröffentlichte Welt Rechte oder eigene Figuren. (Einschätzung, keine Rechtsberatung.)
- Kein festes Datum/Deadline — Fahrplan ist meilensteinbasiert, nicht terminbasiert

## Meilensteine

Fahrplan, Abnahmen und Richtwerte stehen im [Masterplan § 9](planning/QUESTORIA_2_MASTERPLAN.md) (M0 bis M8, seit 25.12.2026 mit Entwicklungssteuerung nach dem Spielausbau und Lernprofilen nach den persönlichen Aufgaben). Der aktive Detailplan steht in [STATE.md](../STATE.md). Der alte Fahrplan (Meilensteine 1 bis 6 der Story-Engine) ist bis Meilenstein 5 umgesetzt; seine Pläne liegen unter [docs/archive/](archive/).

M1 ist abgeschlossen (17.12.2026). Import, zwei Missionen, Fortsetzen nach Neuladen und Releasewechsel im laufenden Spiel sind belegt. Der Autorenlauf mit Claude Code und weitere Zugriffsbelege werden in M2 direkt auf questoria.info erbracht. [Phase 10](archive/2026-12/2026-12-16_questoria-2-m1/phase-10-abnahme.md).

M2 (Veröffentlichen, Teilen, Beiträge) ist seit dem 20.12.2026 abgeschlossen. M3 (Basis, Wirtschaft, Story-Freischaltungen, dynamische Missionen) ist auf questoria.info; Tablet, Ton, Vorlesen und zwei echte Geräte sind ungeprüft ([Betrieb](operations/m3.md)).

## Offene Fragen

- Musik hat noch kein Erzeugungswerkzeug — vor M2 zu entscheiden: lokales Modell, Bezahl-API mit Budget oder lizenzfreie Bibliothek ([ADR-027](decisions/027-autorenebene-php-mcp-auf-strato.md)).
- Kosten einer Zugriffsprüfung je Bild und Ton auf Strato — bis M1 zu messen ([ADR-029](decisions/029-geschuetzte-auslieferung.md)).
- Weitere Betreiberentscheidungen und Risiken: Masterplan § 12.3.

Geklärte Fragen aus dem ersten Ausbau (Koordinaten auf Karten, Tragfähigkeit des Content-Schemas, Browser-Stimme, Vorlesemodus) stehen in der Git-Historie dieser Datei und in den archivierten Plänen.

## Quelle

Produktmodell seit 15.12.2026: [Masterplan Revision 5](planning/QUESTORIA_2_MASTERPLAN.md) und [ADR-026](decisions/026-produktmodell-creator-plattform.md). Das Ursprungskonzept der Story-Engine liegt wortgetreu archiviert unter `docs/archive/2026-07/EduQuest_Engine_MVP_Konzept.md` und beschreibt bewusst den alten Stand.
