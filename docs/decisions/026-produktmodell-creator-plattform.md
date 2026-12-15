# ADR-026 — Questoria wird eine allgemeine Spiele- und Creator-Plattform

**Datum:** 15.12.2026 · **Status:** angenommen

**Vorgänger:** löst den Produktteil von [docs/PROJECT.md](../PROJECT.md) ab (Story-Engine für Kinder von 6–10 Jahren, Content per Git-Commit). [ADR-004](004-event-engine.md) bleibt für Missionen gültig und wird ergänzt. Quelle: [Masterplan Revision 4](../planning/QUESTORIA_2_MASTERPLAN.md) §§ 0, 1.1–1.5.

## Kontext

Questoria war bis M4 eine Story-Engine für Kinder: eine Welt pro Fandom, eine Lernstufe pro Welt, Content als von Hand geschriebene JSON-Dateien, die der Betreiber per `deploy.cmd content` hochlädt. Der Masterplan Revision 4 dreht das Produkt: Jeder angemeldete Nutzer soll eigene Welten über einen MCP-Client (Claude, ChatGPT, Codex) bauen, veröffentlichen und erweitern können, andere Creator schlagen Änderungen vor, alle Welten liegen in einer gemeinsamen Galaxie. Lernen bleibt möglich, ist aber nicht mehr die Zielgruppe.

Die Pokémon-Welt, der Content-Deploy und die vorhandenen Spielstände haben seit 15.12.2026 keinen Bestandsschutz mehr (Plan M0, README „Festgelegt am 15.12.2026“). Die Welt-Ablage in Drive und `data/themes/` sind gelöscht.

## Betrachtete Optionen

1. **Bei der Kinder-Lernplattform bleiben und MCP nur als Werkzeug des Betreibers ergänzen.** Kleinster Umbau, aber Mandanten, Besitz und Beiträge kämen später auf ein Modell mit einer einzigen Rechte-Ebene drauf — der Masterplan nennt genau dieses Nachrüsten als teuersten Fehler (M1: „kein späteres Nachrüsten der Ownership an globalen Pfaden“). Verworfen.
2. **Neubau als eigenes Produkt neben Questoria.** Würfe Event Engine, Galaxie, Karten, Profile und Login weg, die alle tragen. Verworfen (Masterplan § 0 Nr. 1: kein Rewrite).
3. **Allgemeine Creator-Plattform auf dem vorhandenen Code, ohne Bestandsschutz für Altinhalte.** Gewählt.

## Entscheidung

**Produkt.** Questoria ist eine allgemeine Spiele- und Creator-Plattform mit einer gemeinsamen Community-Galaxie. Jeder angemeldete Account kann Spieler und Creator sein. Es gibt keine vorgeschriebene Zielgruppe; Lernen ist eine optionale Mechanik wie jede andere, Lernstufe und Vorlesemodus bleiben als Fähigkeiten erhalten. Welt, Geschichte und Spielspaß bestimmen die Inhalte.

**Hierarchie.** Galaxie → Welt → Gebiet → Mission → Event. Im Code heißen die Ebenen weiter wie bisher (Glossar): Welt = Theme/`themeId`, Gebiet = Etappe bzw. Ortskarte, Mission = Episode, Event bleibt Event. Umbenannt wird erst, wenn eine Stelle ohnehin angefasst wird.

**Welt-Features.** Jede Welt bekommt eine persönliche Basis und eine eigene Wirtschaft je Spielerprofil. Die Basis ist kein Event, sondern ein Welt-Feature mit eigener Route und eigenem Zustand. Missionen bleiben Eventlisten nach ADR-004; Belohnungen und Freischaltungen verbinden beide.

**Wer was liefert.** Die Plattform liefert Mechaniken, Regeln, Renderer, Validierung und Speicherung als Code. Creator liefern über MCP Inhalte und Parameter vorhandener Mechaniken — nie ausführbaren Code, Skripte oder Shader. Eine neue Mechanik bleibt Eventtyp plus Komponente plus Content (Critical Rule 8).

**Kein Bestandsschutz.** Bestandswelten, `deploy.cmd content` als Weg für Welten und alte Spielstände müssen nicht weiter funktionieren. Die Engine-Bausteine (Event Engine, Galaxie, Etappen- und Ortskarte, Profile, Login) bleiben als Code erhalten. Eine neue Testwelt entsteht ab M1 über MCP.

**Betrieb bleibt privat.** Bis zu einer eigenen Go-Entscheidung (Masterplan § 5.8) bleibt der Nutzerkreis privat: Login ist Pflicht, Accounts legt der Betreiber an, keine offene Registrierung.

## Konsequenzen

- `docs/PROJECT.md`, `docs/glossary.md` und `AGENTS.md` werden im selben Zug angeglichen; die Meilensteinliste dort verweist auf Masterplan § 9.
- Fandom-Beispiele im Masterplan begründen keine Lizenz. Solange der Kreis privat bleibt, gilt die bisherige Einschätzung zu geschützten Welten; vor einer Öffnung braucht jede veröffentlichte Welt Rechte oder eigene Figuren.
- Alle Masterplan-Forderungen nach Rückwärtskompatibilität zu altem Content und alten Saves entfallen (Folge-ADRs 030, 031).
- Besitz, Rechte und Beiträge regelt [ADR-028](028-besitz-rechte-und-beitraege.md), den Schreibweg [ADR-027](027-autorenebene-php-mcp-auf-strato.md).
- **Rückweg:** Ein Rückbau auf eine Ein-Betreiber-Plattform ist möglich, solange M1 nicht gebaut ist — dann entfallen Mandanten und Beiträge, die Event Engine bleibt unberührt. Nach M2 mit veröffentlichten fremden Welten wäre der Rückweg ein Datenmigrations- und Rechtefall.
