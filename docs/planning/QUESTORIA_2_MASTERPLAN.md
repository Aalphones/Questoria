# Questoria 2.0 — Masterplan

**Status:** Architektur- und Implementierungsvorschlag · Revision 5 – Entwicklungssteuerung per MCP, drei Rollen, Lernen als Ausbaulinie · 25.12.2026 (Revision 4 vom 15.12.2026: Collaborative Galaxy, Creator Platform & Cinematic Scene Factory)  
**Basis:** `Aalphones/Questoria`, Branch `master` · mandantenfähige, datengetriebene Browser-Spieleplattform mit einer gemeinsamen Community-Galaxie und kollaborativ erweiterten Welten  
**Adressaten:** Plattformbetreiber, Nutzer/Creator, Codex, Claude Code und Content-Agenten  
**Leitsatz:** Questoria liefert Technik, Mechaniken, Spielregeln und Schnittstellen. Agenten liefern über MCP die vollständigen Inhalte und Assets. Jeder Nutzer kann eigene Welten vollständig über MCP erstellen, veröffentlichen und fortlaufend erweitern. Veröffentlichte Community-Welten stehen allen angemeldeten Spielern offen; andere Creator können Änderungen vorschlagen, die ausschließlich nach Zustimmung des Weltbesitzers übernommen werden. Eine neue Welt oder Mission braucht keinen Engine-Release, solange sie vorhandene Fähigkeiten nutzt.

## 0. Entscheidungen auf einen Blick

1. Angular, PHP/MySQL, bestehende Profile, Galaxiekarte, Gebietskarten, Episoden und Event Engine bleiben erhalten. Kein Rewrite.
2. Jede Themenwelt erhält eine eigene persistente Basis, Wirtschaft, Gebiets- und Missionsprogression. Keine Kinder- oder Lernplattform als Produktvorgabe: Lernen ist eine optionale Mechanik wie jede andere. Welt, Story und Spielspaß bestimmen die Inhalte.
3. Gameplay, Rendering, Eingabe, Regeln, Validierung und Fortschrittsberechnung sind vertrauenswürdiger Plattformcode. Content definiert konkrete Spiele, Szenen, Figuren, Gegenstände, Belohnungen, Karten, Werte, Aufgaben und Assets. Kein JavaScript, HTML, Shader-Quellcode oder beliebiger Skriptcode aus Content.
4. **3D-first für neue Premium-Spielwelten**, mit gemeinsamem Szenenvertrag und einem produktiven 3D-Renderer. Babylon.js ist der Integrationsfavorit, Three.js wird in M0 am identischen Szenen-/Gameplay-Test gemessen. 3D für Action und neue Basen anstreben; vorhandene Canvas-Karten und Angular-UI behalten. PixiJS ist optional für tatsächlich benötigte 2D-Spiele bzw. einen nachgewiesenen 2,5D-Fallback, keine zweite Pflicht-Engine.
5. MCP ist ein Produktbestandteil ab dem ersten nutzbaren Ausbau, kein nachträglicher Editor. Discovery, strukturierte Content-Änderungen, Asset-Pipeline, Vorschau, Validierung und Publishing sind eigene Schnittstellen.
6. Agenten schreiben Entwürfe. Nur validierte, versionierte Releases werden für Spieler aktiviert. Die Spieler-API bleibt read-only für Content; eine separate Autoren-API erhält gezielte Schreibrechte.
7. Assets werden über MCP registriert, erzeugt, importiert oder hochgeladen. Die Binärübertragung nutzt bei Bedarf einen separaten gesicherten Upload-Kanal; MCP steuert den Prozess. Keine Annahme, dass jeder Chat-Client beliebige Bilddateien direkt als Tool-Parameter übergeben kann.
8. Der tägliche Agentenlauf nutzt dieselben Authoring-Tools wie ein interaktiver Agent. Kein neues Gameplay pro Tag, keine direkten Produktionsänderungen durch ein LLM, keine Verpflichtung, täglich ungeprüften Content live zu schalten.
9. Das erste Ziel ist eine kleine, hochwertige, vollständig spielbare Referenzwelt. Schon M0 liefert eine steuerbare 3D-Szene mit echtem Spielziel; M2 liefert einen frühen Scene-Compiler-Proof. M4–M7 liefern Premium-Spielsequenzen mit visueller und spielerischer Abnahme, nicht bloß Render-Demos. Eine zweite Themenwelt beweist Wiederverwendbarkeit ohne Plattformänderung (abgesehen von einem ausdrücklich neuen Mechanikmodul).
10. Der Scene Compiler bereitet prozedurale Geometrie, Materialien, Kollisionen, LODs, Texturen und, wo sinnvoll, vorab berechnete Beleuchtung außerhalb der Spielruntime auf. Statische Levels und dynamische Basen erhalten unterschiedliche Beleuchtungsprofile. Kein eigener allgemeiner C++-Renderer als Voraussetzung.
11. Mandantentrennung ab M1, Community-Katalog und kollaborative Beiträge ab M2: Content besitzt einen Owner; Entwürfe sind privat, bewusst veröffentlichte Community-Releases für alle angemeldeten Nutzer spielbar. Beiträge sind isolierte Änderungsvorschläge, keine direkten Fremdänderungen. Nur der Owner genehmigt die Übernahme. Keine globalen Schreibrechte für Agenten.
12. Fortschritt wird nicht über manipulative Rückkehrzwänge gestaltet: kein Verlust bei Abwesenheit, keine Streak-Strafen, keine Echtgeldmechaniken, keine verpflichtenden Rückkehr- oder Wartezwänge. Basis-Upgrades eröffnen neue Möglichkeiten statt alte Missionen zwangsweise schwerer zu machen.

13. **Entwicklung per MCP:** Vorschläge, Aufträge, Freigaben und Verwaltung laufen über dieselbe MCP-Verbindung wie der Weltenbau. Es gibt eine Auftragswarteschlange für Medien und Entwicklung ([ADR-055](../decisions/055-eine-auftragswarteschlange.md), § 5.9).
14. **Drei Rollen:** Betreiber, Autor, Spieler. Alles, was im Browser geht, geht auch per MCP ([ADR-054](../decisions/054-drei-rollen-und-alles-per-mcp.md), § 5.9).
15. **Lernen ist eine eigene Ausbaulinie**, die eine Welt nutzen kann und nicht muss. Die Plattform bleibt eine allgemeine Spiele- und Creator-Plattform ([ADR-056](../decisions/056-lernen-als-eigene-ausbaulinie.md), § 6.5).

## 1. Produktmodell

```mermaid
flowchart TD
  G[Interaktive Galaxie] --> W[Themenwelt]
  W --> B[Persönliche Basis]
  W --> A[Interaktive Gebietskarte]
  A --> M[Mission: Episode]
  M --> E[Eventliste: Dialog / Action / Rätsel / Kampf]
  E --> R[Missionsresultat und Belohnungen]
  R --> B
  B --> U[Ausbau, Produktion, Baupläne, Fähigkeiten]
  U --> A
```

### 1.1 Spielerschleife

Eine Welt betreten, Basis ansehen, Gebiet auswählen, Mission spielen, Belohnungen erhalten, bauen oder verbessern, neue Gebiete und Herausforderungen freischalten. Die Basis produziert währenddessen Ressourcen. Alte Missionen bleiben erneut spielbar, optional mit Medaillen und zusätzlichen Herausforderungsstufen. Jede Welt ist wirtschaftlich getrennt; globale Sammlungen sind eine spätere Erweiterung.

Beispiele für unterschiedliche Content-Pakete:

| Welt | Basis | Ressourcen / Baupläne | Missionen |
|---|---|---|---|
| Miraculous | Heldenquartier, Werkstatt, Trainingsraum | Energie, Material, Kwami-Artefakte | Dachparcours, Yo-Yo-Schwung, Erkundung, Rettung |
| Iron Man | Stark-Labor, Reaktor, Hangar | Energie, Legierungen, Rüstungsteile | Flugkorridor, Zielübungen, Rettung |
| Cars | Radiator Springs, Werkstätten, Garage | Münzen, Ersatzteile, Treibstoff als Spielressource | Zeitrennen, Rundkurs, Überholen |
| One Piece | Pirateninsel und Hafen | Holz, Gold, Vorräte, Schiffsbaupläne | Erkundung, Seefahrt, Kampf |
| Landwirtschaft | Hof, Felder, Ställe | Saatgut, Holz, Ernte, Baupläne | Aufträge, Ernten, Transport, Aufbau |

Die Markenbeispiele sind illustrative Spielvisionen, keine Zusage einer Lizenz. Für öffentlich verbreitete Inhalte sind entsprechende Rechte bzw. eigenständige Figuren und Grafiken erforderlich. Auch beim privaten Betrieb Herkunft und Nutzungsrechte dokumentieren.

### 1.2 Begriffe und Kompatibilität

| Produktbegriff | Bestehende technische Entsprechung |
|---|---|
| Galaxie | `main-hub`, `galaxy-canvas`, `main_hub.json` |
| Welt | Theme / `WorldConfig`, `themeId` |
| Gebiet | Etappe / Arc / Ortskarte; vorhandene IDs und Kartenbeziehungen beibehalten |
| Mission | Episode (`episodeId`), vorhandene Eventliste |
| Spielabschnitt einer Mission | Event; der Agent kann mehrere Events kombinieren |
| Basis | Neues optionales Feature einer Welt, eigene Route und persistenter Zustand |
| Reward | Neue Belohnungsdefinition auf Missionsebene; altes `reward`-Event bleibt kompatibel |

Nicht vorab alle Dateien oder Routen umbenennen. Bestehende Welten ohne Basis-/Wirtschaftsdefinition funktionieren unverändert. Lernstufe und neue Action-Herausforderungsstufe sind getrennte Konzepte. Eine Mission kann unbewertete Action-Events enthalten, ohne die bestehende Lernsterneformel zu verändern.

### 1.3 Creator-Produkt: eine gemeinsame Galaxie

Questoria ist eine allgemeine Spiele- und Creator-Plattform, keine pädagogische Anwendung und kein Produkt mit vorgeschriebener Kinderzielgruppe. Wer bauen darf, entscheidet die Rolle am Konto: Autoren und der Betreiber sind Creator und Spieler, Spieler spielen nur (§ 5.9). Er verbindet einen kompatiblen MCP-Client (ChatGPT, Claude, Codex oder eigener Agent) und erstellt, gestaltet und erweitert ganze Welten. Ein visueller Level-Editor ist keine Voraussetzung. Die Galaxie ist das gemeinsame Entdeckungsmedium, nicht bloß ein privater Dateibrowser.

| Sicht in der Galaxie | Inhalt |
|---|---|
| Community | Alle freigegebenen Community-Welten; Suche, Filter, Weltvorschau, Fortschrittsanzeige |
| Meine Welten | Eigene Welten mit Entwurfs-, Veröffentlichungs- und Beitragsstatus |
| Privat / Vorschau | Nur autorisierte eigene Entwürfe und optional gezielt geteilte Releases |
| Plattformwelten | Kuratierte Referenzwelten nach denselben Content-Verträgen |

Die Community ist die reguläre Sichtbarkeit bewusst veröffentlichter Welten; private Entwicklung und optional private Veröffentlichung bleiben möglich. Der erste Publish zeigt Zielgruppe und Rechtehinweis und erfordert ausdrückliche Bestätigung. Neue Welten erscheinen nach erfolgreichem Publish automatisch als Planet; globale Position, Abstände und Kollisionsfreiheit verantwortet Questoria, Creator liefern Planetendesign, Titel, Vorschau, Tags und Weltbeschreibung. Stabile Positionen aus Welt-ID, räumlicher Index, Pagination/Viewport-Culling und Such-/Listenalternative verhindern, dass tausende Welten die Galaxie unbedienbar machen. Keine fremden privaten Metadaten in Katalog oder Suchindex. Anonymer Zugriff und freie Selbstregistrierung sind nicht automatisch beschlossen; M2 startet mit authentifizierten Accounts, die breite Öffnung des Betriebs erfordert ein gesondertes Go/No-go.

### 1.4 Zusammenarbeit: eine Welt, ein Owner, viele Beiträge

Beispiel: Alice veröffentlicht eine Heldenwelt. Bob entdeckt sie in der Galaxie, spielt sie mit eigener Basis und erstellt per MCP eine neue Story-Mission samt Karte, steuerbarem Charakter-Preset, Medaille und Assets. Er reicht einen Beitrag ein. Alice prüft Diff, Vorschau, Tests, Story-Anschluss und Herkunft, fordert Änderungen an oder genehmigt ihn. Erst ein neuer validierter Release macht den Beitrag für alle Spieler sichtbar. Bob wird als Mitwirkender genannt, ohne Eigentum an der ganzen Welt, Zugriff auf Alice' private Entwürfe oder Spielstände anderer zu erhalten. Alice kann alternativ eigene Inhalte ergänzen; Bob kann parallel eine eigene Welt veröffentlichen.

Der Owner konfiguriert `contributions_enabled` (für neue Community-Welten standardmäßig an, jederzeit abschaltbar), Beitragsrichtlinien, Stil und Story-Kanon. Ein Beitrag basiert auf einem unveränderlichen veröffentlichten Release und besitzt einen isolierten Workspace; keine live geteilten Schreibrechte. Ein Beitrag darf sämtliche für den freigegebenen Änderungsumfang nötigen Content-Typen und Assets liefern. Standardumfang neue Missionen/Level/Gebiete und zugehörige Rewards; globale Wirtschafts-, Story- oder Kartenänderungen sind ausdrücklich als riskant zu kennzeichnen und benötigen passende Beitragsrichtlinien. Der Owner allein entscheidet, ob ein Beitrag übernommen wird; eine technische Validierung oder ein Agenten-Score ist niemals Owner-Zustimmung.

### 1.5 Jede Welt erzählt ihre eigene zusammenhängende Geschichte

Die Hierarchie bleibt Galaxie → Welt → Gebiet → Mission → Event. Jede neu erstellte Community-Welt hat spätestens ab M3 einen Basis-Einstieg, eine definierte Wirtschaft und einen zusammenhängenden Story-Bogen; bestehende Legacy-Welten bleiben spielbar. Missionen sind keine zufällig zusammengewürfelten Minispiele: sie haben erzählerische Funktion, Ziele, konkrete Belohnungen und Anschluss an vorherige Ereignisse. Gebiete besitzen eigene Karten, Atmosphäre, Figuren, Leveldesign und Freischaltbedingungen. Der Ausbau der persönlichen Basis eröffnet neue Gebiete, Missionen, Fähigkeiten und höhere Herausforderungen; bereits geschaffte Inhalte bleiben spielbar. Ressourcen, Awards, Medaillen, Sammelobjekte und Baupläne sind weltbezogene Content-Definitionen samt Assets, nicht globale fest codierte Kategorien.

Jede Welt pflegt eine versionierte `world_bible` (Prämisse, Ton, Art Direction, Orte, Figuren, Chronologie, bereits etablierte Fakten, offene Handlungsfäden, Story-/Gameplay-Grenzen), einen Gebiets-/Missionsgraphen mit stabilen IDs und einen Progressionsvertrag. Agenten lesen diese Verträge vor jeder Änderung. Beiträge und tägliche Erweiterungen liefern einen Story-Anschluss und markieren Widersprüche bzw. bewusste Kanonänderungen. Der Validator prüft Referenzen, Erreichbarkeit, Zyklen in zwingenden Voraussetzungen, Reward-Quellen und Progressionsblockaden; menschliche Owner-Abnahme prüft narrative Qualität. Kein generatives Umdichten laufender Storys beim Spielen.

**Vertragsgrenze:** Nutzer liefern sämtliche Inhalte und Parameter angebotener Mechaniken, keine ausführbaren Mechaniken. Jede neue Fähigkeit entsteht als versionierte, getestete Plattform-Capability. Der Agent ist Bevollmächtigter des Nutzers, nicht selbst Eigentümer. Kollaboratives Authoring ist kein Echtzeit-Multiplayer; jeder Spieler hat eigene Basis, Wirtschaft und Fortschritt.

## 2. Ist-Stand und Repo-Schnitt

Ausgewertet: [`AGENTS.md`](https://github.com/Aalphones/Questoria/blob/master/AGENTS.md), [`docs/PROJECT.md`](https://github.com/Aalphones/Questoria/blob/master/docs/PROJECT.md), [`STATE.md`](https://github.com/Aalphones/Questoria/blob/master/STATE.md), [`docs/code-map.md`](https://github.com/Aalphones/Questoria/blob/master/docs/code-map.md), ADR-004/005/007/008, Authoring-Toolkit und relevante TypeScript-/PHP-Dateien. Kein lokaler Build oder Gerätetest. Die eigentlichen `data/themes/` liegen außerhalb von Git (Drive-Junction); ihre Inhalte wurden nicht geprüft. Vor Beginn aktuellen Branch-Stand, lokale Daten und offene Smoke-Tests prüfen.

| Befund | Konsequenz |
|---|---|
| `event-type-map.ts`: Lazy-Imports, Config Guards, `SCORED_EVENT_TYPES` | Neue Eventtypen registrieren, kein `@switch` im Episode-Gerüst. |
| `EpisodeRun.finish()` akzeptiert heute `story` oder `scored`; speichert Eventindex | Bestehenden Abschluss beibehalten; Action-Ergebnisse und genau-einmalige Belohnung über klaren neuen Missionsabschlussvertrag ergänzen. |
| `ContentService`: zentrale Lese-/URL-Stelle, Cache nach Welt/Event | Release-ID bzw. Manifest in Cache-Schlüssel aufnehmen; keine direkte Content-Ladung in Einzelspielen. |
| `SavegameService`: gesamter Weltzustand, lokaler Spiegel, sofortige PUTs | Sequenziellen Write-Queue je Profil/Welt und revisionsbasierte Konfliktprüfung einführen; nicht pro Frame speichern. |
| `SavegameValidator.php`: Version 1, 256 KiB | Version 1 kompatibel erweitern, fehlende Felder defaulten; Größenbudget testen. Erst bei Bedarf neue Version/Storage. |
| `galaxy-renderer.ts` und Kamera-/Gestenmodule | Designvorbild und Kandidaten für gemeinsame Gestenlogik, kein Einheitsrenderer erzwingen. |
| `ContentFileService.php`: Sitzungsschutz, MIME-Liste | GLB/glTF/KTX2 nach Bedarf; sichere SVG-/Bildprüfung; Assetzugriff nach Release-Sichtbarkeit und ACL absichern. |
| `data/_authoring/`: Schema-Doku, LLM-Prompt, Bild-/Voice-Tools | Zu maschinenlesbarer, versionierter Authoring-Registry erweitern. Pflicht: Schema, Beispiele, Prompts und Code gemeinsam ändern. |
| Shared Hosting ohne Shell, `deploy.cmd content` spiegelt Dateien | MCP- und Build-/Asset-Worker außerhalb des Shared Hosts; contentbezogene Release-Aktivierung über geschützte generische Schnittstelle. |
| `STATE.md`: Kartenumbau-Smoketest noch offen | M0 beendet/prüft Baseline vor Änderungen. Offene Sammelkarten-Arbeit integrieren oder bewusst zurückstellen, nicht stillschweigend verwerfen. |

### 2.1 Welche ADRs müssen angepasst werden?

Neue ADRs in fortlaufender Nummerierung nach Prüfung des tatsächlichen Repos. Keine bestehenden historischen ADRs überschreiben, sondern Nachfolger/Ergänzungen verlinken.

- **Produktmodell:** `docs/PROJECT.md` und Glossar aktualisieren: von Story-Engine zur Spieleplattform, Kinder-/Lernzielgruppe als verbindliche Vorgabe entfernen, bestehende Lern-/Vorlesefunktionen als optionale Capabilities kompatibel halten.
- **Autorenebene:** Critical Rule 1 präzisieren: Spieler-API und freigegebene Releases bleiben unveränderlich/read-only. Authoring-MCP ist ein ausdrücklich separater, kontrollierter Schreibweg. Alte Regel verbot jeden Content-Schreibendpoint; diese Änderung ist eine bewusste Architekturentscheidung.
- **Gameplay:** ADR-004 bleibt für Missions-Events gültig. Die persistente Basis ist kein künstlich endloses Event, sondern ein Welt-Feature. Die Plattform muss Missionsabschluss und Weltfortschritt verbinden, ohne eventtypspezifische REST-Routen.
- **Szenen:** Zwei Dialogplätze bleiben eine Regel ausschließlich für Dialoge. Neue Szenentypen erhalten eigene Koordinatenverträge; bestehende Kartenprozentwerte unverändert.
- **Release, Besitz und Speicherung:** ADR-008 wird ergänzt bzw. für Mehrnutzer-Content abgelöst: Login bleibt verpflichtend, aber ein gültiges Cookie allein genügt nicht mehr. Weltbezogene Zugriffskontrolle auf Katalog, JSON, Assets und Saves. Neue ADRs für Ownership, Community-Katalog, Beitragsworkflow, ACL, Freigaben, Widerruf, Content-Revisionsregeln und getrennte Creator-/Spielerrollen. Bestehende Betreiberwelten explizit einem Owner zuordnen und ihre bisherigen Zugriffsrechte bei der Migration erhalten.
- **Betrieb:** PHP/MySQL/Shared Hosting der Spieleranwendung behalten. Separater Authoring-Worker ist eine neue, begrenzte Infrastrukturentscheidung; keine Containerpflicht für das Spiel.

## 3. Zielarchitektur und Verantwortlichkeiten

```mermaid
flowchart LR
  C[ChatGPT / Claude / Codex / Daily Runner] -->|MCP tools| A[Authoring Gateway]
  A --> ACL[Creator Identity / World ACL / Quotas]
  ACL --> D[Draft Store + Asset Registry]
  A --> V[Schema / Semantik / Asset / Playability Validation]
  A --> J[Asset Worker: ComfyUI / APIs / Optimizer]
  A --> SC[Scene Compiler: Geometry / Bake / Pack / Test]
  SC --> D
  V --> P[Review + Release Builder]
  J --> D
  D --> V
  P -->|signiertes/autorisiertes Release| PHP[PHP Content Delivery / Publish Control]
  PHP -->|authorized immutable assets + JSON| UI[Angular Player]
  PHP --> ACL2[World ACL projection / revocation]
  UI --> S[Savegame API / MySQL]
  UI --> MAP[Galaxy / Gebietskarten]
  UI --> BASE[Base Builder + isometrische 3D-Szene]
  UI --> EVENT[Event Engine]
  EVENT --> ACTION[Gemeinsame 3D-Szenenruntime + Spielcontroller]
  EVENT --> LEGACY[Bestehende Events]
```

### 3.1 Vier Grenzen

| Ebene | Darf | Darf nicht |
|---|---|---|
| Plattformcode (TypeScript/PHP) | Regeln, Renderer, Controller, generische Behaviors, Auth, Save, Validation | Fandom-Sonderlogik, konkrete Level als Code |
| Content-Agent | Definitionen, Szenen, Missionen, Aufgaben, Texte, Medien, Parameter, Referenzen | beliebige Skripte oder neue Mechaniken einschleusen, Spielstände ändern |
| Autorenservice | Berechtigungen, Entwürfe, Revisionen, Upload, Asset-Jobs, Validierung, Release | sich als Spieler anmelden, ungeprüften Content ausliefern |
| Spielruntime | ausgewählte Release-Version laden, Content interpretieren, Zustände speichern | Drafts lesen, externe Content-URLs zur Laufzeit nachladen, Assets generieren |

Neues Gameplay entsteht durch neue Engine-Fähigkeiten mit getesteten Contracts. Neuer Content entsteht ohne Codeänderung. MCP beschreibt nicht nur vorhandene Dateien, sondern den exakten Funktionsumfang der installierten Engine.

### 3.2 Technologieentscheidungen (Vorschlag)

- **Angular:** bestehende Standalone Components, Signals für UI-Zustand, Lazy Loading. Kein Signal pro Mesh pro Frame.
- **3D-Renderer: Babylon.js als Favorit, Three.js als gleichwertig zu prüfender Kandidat.** M0 entscheidet anhand eines identischen Szene-/Spieltests, nicht anhand eines Demo-Videos. Babylon bietet integrierte Szenen-/Kamera-/Gameplay-Infrastruktur; Three bietet große Rendering-Flexibilität. Beide beherrschen prozedurale Geometrie und GLB-Import. Genau **einen** produktiven 3D-Renderer auswählen; kein dauerhaftes doppeltes Rendering-Framework. WebGL2 ist die Mindestbasis; WebGPU optional nach Test von Qualität, Fallback, Treibern und Mobilgeräten. Vor Engine-Erzeugung entscheiden, nicht live zwischen Backends umschalten.
- **Rendering:** PBR/IBL, vorab berechnete diffuse Beleuchtung und lokale Lightmaps, Light Probes für bewegte Figuren, dynamische direkte Beleuchtung und begrenzte Schatten, Tone Mapping, Nebel, Partikel, Wasser/Reflexionen und skalierbare Qualität. High-End-Effekte nur, wenn der konkrete Benchmark sie trägt. Keine eigenen Shader aus Content; registrierte Plattformshader/-materialfamilien.
- **Scene Compiler:** versionierter Node/TypeScript-Core mit isolierten Worker-Jobs (z. B. Blender Headless/Cycles für UV-/Lightmap-Bakes, glTF-Transform und KTX2-Encoding für Assets, Playwright für Previews). Werkzeuge zunächst als Kandidaten messen; kein eigener Pathtracer, keine Verpflichtung zu Blender für jedes Objekt. Generiere Geometrie aus typisierten Parametern, exportiere GLB plus Gameplay-Metadaten. Compile außerhalb des Shared Hosts und nicht zur Laufzeit auf dem Tablet.
- **2D und UI:** Angular/DOM/SVG für HUD und zugängliche Menüs, bestehender Canvas für Galaxie/Karten. PixiJS nur bei konkretem Bedarf (hochwertiges 2D-Spiel oder geprüfter 2,5D-Fallback); keine pauschale Migration. 2D-Assets und UI-Icons bleiben vollwertige Content-Typen.
- **Bewegung:** Kinematische Controller für Runner, Flight und Arcade Racing als Basis, mit einfachen Collidern und festen Simulationsschritten. Begrenztes freies Third-Person-Laufen als eigene Fähigkeit erproben. Havok bzw. eine kompatible Physikbibliothek optional für tatsächlich nötige dynamische Körper/Constraints; erst nach Vergleich mit einfacheren Verfahren. Kamera, Inputs, Ziele und Feedback haben denselben hohen Qualitätsanspruch wie Rendering.
- **Authoring Core:** TypeScript/Node mit offizieller MCP-SDK-Version, JSON Schema (2020-12) + einheitlicher Validator (z. B. Ajv), normale CLI/Unit-Tests. Schemaquellen und TypeScript-Typen nicht auseinanderlaufen lassen. Bestehende Runtime-Guards inkrementell auf dieselben Regeln ausrichten; Semantikprüfungen in getesteten Funktionen.
- **MCP Transport:** lokales stdio für Codex/Claude Code und Remote Streamable HTTP über HTTPS für kompatible Chat-Clients. Dieselben fachlichen Funktionen. Aktuelle Protokollversion und SDK-Kompatibilität vor Installation prüfen; keine selbst geschriebene MCP-Protokollimplementierung.
- **PHP:** nur generische Content-/Release-/Save-Operationen, keine Spielmechaniken pro Event. Autorisierte Release-Übertragung getrennt von Spieler-Cookies.
- **Asset Worker:** ComfyUI auf vorhandenem Rechner, optional API-basierte Generatoren, Bild-/Audio-/GLB-Optimierung und Validierung. Worker darf auf separatem Host laufen. Lokaler Rechner muss verfügbar sein oder Jobs bleiben explizit pending/failed. Kein ComfyUI-Port öffentlich exponieren.

### 3.3 Vorgeschlagene Ordner (an vorhandene Conventions anpassen)

```text
frontend/src/app/
  features/base/                   # Welt-Feature, Route, Baumenüs
  features/events/traversal-3d/    # neue Events mit Lazy-Imports
  features/events/flight-3d/
  features/events/racing-3d/
  game/
    economy/                      # reine Regeln und Transaktionen
    progression/                  # Freischaltregeln, Belohnungen
    scene-3d/                     # ausgewählter Renderer, Materialien, Licht, Kamera
    scene-2d/                     # nur bei Bedarf: 2D-Sprites / Fallback
    action-3d/                    # Track, Controller, Input, VFX, Objectives
  services/                       # bestehende Content-/Save-Dienste ausbauen
backend/src/
  ...                             # vorhandene Controller/Services
  ...                             # generische Release- und Authoring-Import-Grenze
data/_authoring/
  schemas/                        # maschinenlesbarer Content-Vertrag
  examples/                       # kleine lauffähige Referenzen / Fixtures
  ...                             # bestehende Bild-/Voice-Tools und Dokumentation
tools/authoring/                  # vorgeschlagener Node-Workspace
  core/                           # Draft-/Asset-/Release-Funktionen
  mcp/                            # MCP-Adapter (stdio / HTTPS)
  cli/                            # dieselben Operationen für CI und lokale Tests
  worker/                         # Job-Adapter und Asset-Aufbereitung
  scene-compiler/                 # deklarative Generatoren, Bake, Pack, Preview
    generators/                   # registrierte vertrauenswürdige Geometrie-Rezepte
    bake/                         # optionaler Offline-Licht-/UV-Worker
    tests/                        # deterministische Geometrie- und Budgettests
  tests/
docs/planning/                    # dieser Masterplan, je Meilenstein Detailplan
```

Ordnernamen sind Vorschläge, keine Aussage über vorhandene Dateien. Vor dem Coding `AGENTS.md`, `docs/conventions/` und `docs/code-map.md` beachten. Gemeinsame Abstraktionen erst extrahieren, wenn ein zweiter konkreter Nutzer existiert. Kein generisches ECS vorab.

### 3.4 Mandanten-, Besitz- und Beitragsmodell (verbindlich ab M1/M2)

Seit 25.12.2026 erstellt nicht mehr jeder Account Welten: Rollen und wirksame Rechte stehen in § 5.9 und gehen den folgenden Sätzen vor.

Ein Mandant ist ein Account. Bestehende Benutzer-/Profiltrennung beibehalten; Profile sind optionale persönliche Spielidentitäten, keine Kinderkonten als Produktannahme. Jeder reguläre Account kann eigene Welten erstellen. Ein Owner pro Welt; Teamorganisationen, Eigentumsübertragung und gemeinsames Live-Editieren bleiben später. IDs serverseitig erzeugen, global eindeutig bzw. weltbezogen; Slugs dürfen sich wiederholen. Keine Berechtigungsentscheidung aus einem vom Agenten gelieferten `owner_id`, Pfad oder Anzeigenamen.

| Entität (logisches Modell, keine Pflicht zu je einer SQL-Tabelle) | Schlüssel / Verantwortung |
|---|---|
| Account | Login, Rollen, Scopes, Quoten, Moderationsstatus |
| World | globale `world_id`, Owner, Slug, Status, aktive Release-ID, Sichtbarkeit, Beitragsrichtlinie und deren Revision |
| WorldGrant | `world_id`, Zielaccount, `play`, Status; optional für private Releases |
| Draft | Welt, Basisrelease, Revision, Ersteller, Workspace-ACL, Status |
| Contribution | `contribution_id`, Welt, Basisrelease, Contributor, isolierter Draft, Diff, Prüfhash, Lizenz-/Credit-Metadaten, Status |
| ContributionDecision | Owner, Beitrag, exakte Revision/Diff-Hash, Entscheidung, Begründung, Zeit, Zielrevision |
| Release | unveränderliches Manifest, Vorgänger, Schema-/Engine-Version, Autoren-/Beitragsreferenzen, Freigabe-/Moderationsstatus |
| Asset | Besitzer, erlaubter Nutzungsbereich, Hash, Rollen, Herkunft, Lizenz, Status |
| Job | Account/Welt/Draft-Revision, Typ, Budget, Status, Output-Refs |
| PlayerState | Profil + globale Welt-ID, eigene Basis/Wirtschaft, Release-/State-Revision |
| ModerationCase | Meldung, betroffener Release/Asset/Account, Status, auditierte Entscheidung |

| Aktion | Spieler | Contributor | Owner | Operator |
|---|---|---|---|---|
| Community-Release spielen | ja | ja | ja | ja (als Spieler) |
| Eigenen Save bearbeiten | ja | ja | ja | nur eigener Save |
| Fremden öffentlichen Stand als Beitragsbasis lesen | ja, veröffentlichte Informationen | ja, erlaubte Authoring-Definitionen | ja | nur zweckgebunden |
| Isolierten Beitragsdraft bearbeiten/einreichen | nein ohne Contributor-Kontext | eigener | eigener bzw. eingereichte Vorschau lesen | kein allgemeines Recht |
| Beitrag genehmigen/übernehmen | nein | nein | nur eigene Welt | nein als Ersatz für Owner |
| Release veröffentlichen | nein | nein für fremde Welt | eigene Welt | nur technischer Publisher bzw. auditierte Moderation |
| Welt sperren / Rechtefall bearbeiten | melden | melden | eigene Welt zurückziehen | auditierte Moderation |

Creator-Rollen sind weltbezogen: derselbe Account ist Owner seiner eigenen Welt und Contributor einer anderen. Agent-Tokens sind widerrufbar, kurzlebig bzw. erneuerbar, an Account und optional Welt/Beitrag gebunden; Scopes ergänzen Objekt-ACL. Publisher hat keinen allgemeinen Zugriff auf Saves. Ein Contributor kann nicht fremde Owner-Drafts oder unveröffentlichte Assets sehen. Owner bekommt eingereichte Vorschau und notwendige Asset-Rechte zur Prüfung, nicht das private Asset-Archiv des Contributors. Änderungen an Sichtbarkeit und Beitragsrichtlinie sind separate, bestätigte Aktionen.

**Asset-Rechte:** Spielen gewährt Auslieferung der für einen Release nötigen Medien, nicht allgemeine Quell-Asset-/Remixrechte. Beitrag darf bestehende veröffentlichte Assets innerhalb derselben Welt per ID referenzieren, sofern die Welt-/Asset-Richtlinie das gestattet. Neue Assets bleiben beim Contributor; Einreichung dokumentiert die erforderliche Nutzungsfreigabe für Prüfung, Übernahme, Auslieferung und Rollback der konkreten Welt. Keine implizite Übertragung an den Owner, kein automatischer weltübergreifender Remix. Nicht kompatible Lizenzen blockieren Übernahme. Hash-Deduplikation darf weder Existenz noch Inhalt fremder privater Assets preisgeben; physische Deduplikation nur mit getrennten logischen Rechtebezügen. Browser können gelieferte Assets speichern; kein DRM-Versprechen.

**Community-Zugriff:** `COMMUNITY`-Releases sind für alle berechtigten angemeldeten Accounts auffindbar und spielbar. Private Releases sind nur Owner bzw. konkreten `play`-Grants zugänglich. Widerruf eines privaten Grants hat keine Wirkung auf einen weiterhin als Community freigegebenen Release. Rückzug/Sperre entfernt Katalogeintrag und blockiert neue Requests; lokal bereits geladene Bytes sind nicht rückholbar. Beim nächsten Online-Check Zugriff verweigern und private Caches bereinigen. Spielstände bleiben nach definierten Lösch-/Aufbewahrungsregeln erhalten; Owner erhält nie Zugriff darauf.

## 4. Content-Vertrag — der Baukasten für Agenten

### 4.1 Inhaltstypen, die über MCP vollständig lieferbar sein sollen

| Definition | Agent liefert | Engine liefert |
|---|---|---|
| Welt | Name, Stil, Cover, Galaxie-Position/Meta, Startgebiet, Basis, Regeln | Weltenauswahl, Laden, Weltkontext |
| Gebiet | Karte, Anker, Wege, Freischaltung, Missionsreihenfolge, Atmosphäre | Navigation, Nebel, Progression, Eingabe |
| Mission/Episode | Titel, Briefing, Eventliste, Bedingungen, Belohnungs-IDs | Eventsequenz, Retry, Abschluss, Save |
| Aufgaben | Lernvarianten, Fragen, Antworten, Bilder, Audio | bestehende Auswertung und Varianten |
| Ressourcen | IDs, Namen, Icons, Lagergrenzen, Formatierung | Bestände, Produktion, Transaktionen |
| Gegenstände | Sammelobjekte, Material, Ausrüstung, Eigenschaften und Medien | Inventar, freigegebene Item-Funktionen |
| Medaillen und Sammelobjekte | Grafik, Kriterien, Titel, Rarität, Sammlung | Auswertung, einmalige Vergabe, Anzeige |
| Baupläne und Gebäude | Kosten, Stufen, Footprint, Icons, Sprites/Modelle, Slots, Produktionsrezepte | Platzierung, Kostenabzug, Ausbau, Zeitberechnung |
| Charaktere/Fahrzeuge | Bilder, GLB/Rig/Animationen, Profil, Collider, Parameter, Effekte, Audio | Steuerung, Kamera, Zustandsautomat, Kollision, Fähigkeit |
| Level-Assets | Terrain, Hintergründe, Deko, Straßen, Plattformen, Gegenstände, Hindernisse, Interaktionsobjekte | Scene Graph, Renderer, Laden, Kollision und registrierte Interaktionen |
| Szenen und Strecken | Layout, Prefabs, Koordinaten, Pfade, Spawnpunkte, Ziele, Licht-/Wetterprofile | Szenenaufbau, Bewegung, Objective-System, Performance |
| Schwierigkeit | passende Varianten, sichere Parameter, Zielwerte, Belohnungen | Auswertung, Limits, Auswahl, Progression |
| Audio / Sprache | Musik, Effekte, Dialogtexte, Aufnahmen | Wiedergabe, Mixer, Vorlesemodus |

**Wichtig:** Ein Agent kann Belohnungen definieren, nicht einem Spieler direkt 10.000 Ressourcen gutschreiben. Ein Agent kann eine steuerbare Figur als Asset/Preset liefern, nicht eine neue Bewegungsengine in JSON. Technische Grundgerüste und kontrollierte Fähigkeiten sind Engine-Code; deren konkrete Ausgestaltung und Bindings sind Content.

### 4.2 Datei- und ID-Konventionen

Bestehende `data/themes/<theme_id>/world_config.json`, `episodes/`, `events/`, `cards.json`, Karten und Audio behalten. Neue optionale Kataloge/Unterordner, nur bei Bedarf laden:

```text
world_config.json
assets.json                  # Asset-ID -> Hash, Typ, Variante, Rolle, Metadaten
resources.json
items.json
rewards.json                 # Medaillen, Sammlungen, Reward-Pakete
buildings.json
blueprints.json
progression.json
characters.json
prefabs.json
materials.json               # PBR-Assets, Parameter und Materialfamilien
lighting_profiles.json       # statisch/hybrid/dynamisch, Qualitätsvarianten
generator_presets.json       # typisierte, versionierte Geometrie-Rezepte
base/base.json
scenes/<scene_id>.json
tracks/<track_id>.json
compiled/<scene_id>/manifest.json # abgeleitet, nur Compiler schreibt; GLB/Lightmaps/Collider
maps/...                     # vorhandene Kartenkonvention ergänzen
episodes/...                  # vorhandenes Missions-/Episode-Format
events/...                    # vorhandenes Event-/Variantenformat
```

Intern stabile snake_case-IDs; bestehende ID-Längen/-Muster beibehalten. Assets über ID referenzieren statt beliebige Pfade/URLs zu erlauben. Versionierte Definitionen, Referenzen nur innerhalb freigegebener Welt bzw. explizit gemeinsamer Bibliothek. Kein Spielerstatus in Content. Bestehende Releases bleiben unverändert; publizierte IDs nicht löschen oder neu verwenden, sondern deprecate/alias/migrieren.

### 4.3 Beispiel-Contracts (Entwürfe, nicht aktuelles Repo-Schema)

Gebäude mit automatischer Produktion, Stufen und eigenen Grafiken:

```json
{
  "id": "energy_reactor",
  "name": "Energiegenerator",
  "blueprint_id": "reactor_plan",
  "footprint": [2, 2],
  "levels": [
    {"level": 1, "asset_id": "reactor_l1", "cost": {"metal": 30},
     "production_per_hour": {"energy": 12}, "storage_bonus": {"energy": 100}},
    {"level": 2, "asset_id": "reactor_l2", "cost": {"metal": 60, "energy": 20},
     "production_per_hour": {"energy": 25}, "storage_bonus": {"energy": 200}}
  ]
}
```

Belohnungspaket und Medaillendefinition (separate Kataloge):

```json
{
  "id": "rooftop_first_clear",
  "first_clear": {"resources": {"metal": 20, "energy": 10}, "blueprints": ["reactor_plan"], "items": ["paris_badge"]},
  "repeat_clear": {"resources": {"metal": 4}},
  "medals": [{"id": "rooftop_gold", "condition": {"type": "finish_with_collectibles", "minimum": 15}}]
}
```

```json
{"id": "rooftop_gold", "name": "Dachprofi", "asset_id": "medal_rooftop_gold", "collection": "paris_heroes"}
```

Eine steuerbare Figur als Datenobjekt (GLB-Asset im Assetkatalog registriert):

```json
{
  "id": "hero_swing",
  "model_asset_id": "hero_rigged_glb",
  "movement_profile": "runner_swing_v1",
  "capsule": {"height_m": 1.65, "radius_m": 0.28},
  "animations": {"idle": "Idle", "run": "Run", "jump": "Jump", "swing": "Swing", "land": "Land"},
  "attachments": {"rope_origin": "hand_r"},
  "parameters": {"max_speed_mps": 10, "jump_height_m": 1.8},
  "portrait_asset_id": "hero_portrait"
}
```

Der Charaktercontroller benutzt stabile logische Animationsslots; Agent oder Worker bindet tatsächliche Clipnamen des Rigs. Keine unbelegten Clips. Validator prüft glTF-Inhalt und erforderliche Animationen/Nodes. Basiskollision wird explizit definiert, nicht aus visueller Mesh-Geometrie erraten. Optionaler Fallback: Runtime-Platzhalter nur in Vorschau, für endgültige Referenzmissionen vollständiger Asset-Satz.

Lebendige Szene mit kontrollierten Verhaltensweisen (optionales 2D-Profil; neue Premium-Szenen nutzen den 3D-Vertrag in Abschnitt 7):

```json
{
  "id": "paris_base_scene",
  "renderer": "scene_2d_v1",
  "grid": {"type": "isometric", "width": 12, "height": 12},
  "objects": [
    {"id": "river", "prefab": "river_surface", "position": [2, 8], "behaviors": [{"type": "texture_scroll", "speed": 0.1}]},
    {"id": "citizen_1", "prefab": "citizen", "position": [1, 2], "behaviors": [{"type": "follow_path", "path_id": "street_a", "speed": 0.5}]}
  ]
}
```

Missionen behalten das Episodenformat. Neue Action-Konfigurationen können inline sein, wenn keine Lernvarianten benötigt werden; falls die bestehende Resolver-Konvention eine ausgelagerte Variante verlangt, eine bewusst dokumentierte kompatible Erweiterung bzw. Varianten für alle Lernstufen verwenden. Keine parallele Mission-Engine erfinden.

```json
{
  "type": "traversal_3d",
  "config": {
    "track_id": "rooftops_01",
    "character_id": "hero_swing",
    "challenge_profile": "easy",
    "objectives": [{"type": "reach_finish"}, {"type": "collect", "item_id": "energy_orb", "count": 10}]
  }
}
```

Die Reward-ID gehört zur Missionsdefinition, nicht als unkontrollierbare Auszahlung in der Frame-Logik. Missionsabschluss liefert Ergebnisdaten, die die Progression auswertet. Schema-Beispiele im Plan werden bei Implementierung auf exakt unterstützte Felder reduziert.

#### Story-Kanon und Beitragskontext (ab M2/M3, vorgeschlagener Vertrag)

```json
{
  "world_bible": {
    "premise": "Eine zerfallene Inselstadt wiederaufbauen und ihre Geschichte entdecken.",
    "tone": "abenteuerlich, atmosphaerisch",
    "art_direction_id": "island_ruins",
    "facts": [{"id": "old_harbor", "text": "Der alte Hafen ist seit dem Sturm gesperrt."}],
    "open_threads": [{"id": "lost_lighthouse", "summary": "Was geschah mit dem Leuchtturm?"}]
  },
  "contribution_policy": {
    "enabled": true,
    "allowed_kinds": ["area", "mission", "scene", "reward", "medal", "asset"],
    "requires_owner_review": true
  }
}
```

Das Beispiel zeigt das Zielmodell; nicht sämtliche Felder und Content-Kinds sind schon in M2 produktiv. Discovery liefert nur tatsächlich implementierte Kinds. `requires_owner_review` ist eine unveränderliche Plattformregel, kein vom Agenten abschaltbares Flag. Die Story-Bible ist für die Autoren bestimmt; Spieler erhalten nur freigeschaltete Story-Informationen. Keine Spoiler in der Galaxie-Vorschau. Für den Freischaltgraph gilt: `completed_mission_ids`, Story-Fakten und Basislevel sind persönliche Save-Daten; Voraussetzungen und Story-Definitionen sind Content. Belohnungs- und Produktionsdefinitionen dürfen vom Agenten geliefert werden, Auswertung und Gutschrift bleiben Plattformlogik.

### 4.4 Capability Registry (Single Source of Truth)

Der Agent darf nicht raten, welche Mechaniken existieren. Versionierter, aus tatsächlichen Registrierungen und Schemas erzeugter Katalog, gemeinsam mit Frontend-/Authoring-Release gebaut und deployed. Ein Capability-Eintrag hat ID, Version, Status `available|experimental|retired`, Konfigurationsschema, Beispiele, unterstützte Renderer/Controller, Asset-Slots, Objectives, Ergebnisfelder, Grenzwerte, Abhängigkeiten und Eingabeanforderungen. Nur `available` in Produktionscontent; `experimental` höchstens in Preview. Keine Registrierung im Autorenkatalog, wenn der Frontend-Eventtyp noch fehlt.

Beispiel für einen Discovery-Eintrag:

```json
{
  "id": "traversal_3d", "version": 1, "status": "available",
  "controllers": ["runner_v1", "runner_swing_v1"],
  "required_assets": ["character_model", "track", "environment_materials"],
  "animation_slots": ["idle", "run", "jump", "land"],
  "objectives": ["reach_finish", "collect"],
  "result_fields": ["completed", "collectibles", "elapsed_ms", "retries"],
  "schema_ref": "event/traversal_3d/v1",
  "constraints_ref": "mobile_action_v1"
}
```

`get_capabilities` nennt auch aktive Engine-/Schema-Version, aktuelle Release-Kompatibilität, erlaubte Asset-MIME-Typen, Byte-/Geometriegrenzen, registrierte Generatoren, Materialfamilien, Beleuchtungs- und Qualitätsprofile und ob Worker verfügbar sind. Generatoren mit Version, Parametergrenzen, Ausgabevertrag, Kosten-/Komplexitätslimits und kompatiblen Spielprofilen veröffentlichen; Compiler- und Runtime-Version müssen zum Manifest passen. Der Agent liest Detail-Schemata bedarfsgerecht; keine riesige Toolbeschreibung mit allen Regeln.

## 5. MCP als Authoring-Schnittstelle

### 5.1 Bedienprinzip

Ein Agent kann per MCP eine Welt vollständig neu anlegen, eigene Welten erweitern, Community-Welten untersuchen und isolierte Beiträge einreichen, Gebiete und Missionen editieren, sämtliche Konfigurationskataloge pflegen, Assets einreichen, Generierung beauftragen, die Welt testen und eine Veröffentlichung beantragen. Keine Shell- oder rohe Dateisystem-API, keine unkontrollierten Delete-Tools. Alle Änderungen arbeiten mit Draft-ID, Revision und validierten IDs; Antworten sind strukturiert, paginiert und geben konkrete Korrekturpfade zurück. Jeder Aufruf läuft mit authentifiziertem Creator-Kontext und serverseitiger Welt-/Asset-Autorisierung. Der Nutzer muss keine Plattformdateien, FTP-Zugänge oder Git-Commits kennen.

### 5.2 Tool-Katalog (Ausbau nach Meilensteinen)

Die nachfolgenden Toolnamen sind der geplante öffentliche Contract, keine derzeit installierten MCP-Tools. Gruppierte CRUD-Funktionen halten die Tool-Liste für Agenten beherrschbar; fachliche Typen und Allowed Operations kommen aus Discovery.

| Tool | Wesentliche Argumente / Ergebnis | Meilenstein |
|---|---|---|
| `get_identity` | eigener Account, Scopes, Quoten, eigene Rollen; keine fremden Profil-/Spielerdaten | M1 |
| `get_capabilities` | optionale Kategorie; verfügbare Mechaniken, Limits, Engine-/Schema-Version | M1 |
| `get_schema` | type, version; JSON Schema, kurzes Beispiel, Referenzregeln | M1 |
| `list_worlds` | Filter owned/community/shared/platform, Suche/Tags, Cursor; ausschließlich autorisierte Welten, Revision, Status | M1/M2 |
| `get_world` | world_id, release_id oder draft_id; Weltübersicht, Gebiete, Basis-Info, Story-Kanon und Beitragsrichtlinie | M1 |
| `list_content` | draft/release, kind, Filter, Cursor; Objekte/IDs/Referenzen | M1 |
| `get_content` | context, kind, id; Definition und Referenzen | M1 |
| `begin_draft` | world_id, base_release, purpose; eigener Draft oder ausdrücklich autorisierter Beitragsworkspace | M1/M2 |
| `create_world` | draft_id, expected_revision, definition; neue Welt / ID | M1 |
| `upsert_area` | draft_id, expected_revision, definition; Gebiet und Kartenverknüpfung | M1 |
| `upsert_mission` | draft_id, expected_revision, definition; Episode, Eventliste, Reward-Refs | M1 |
| `upsert_content` | draft_id, expected_revision, kind, definition; Aufgabe, Event, Charakter, Asset-Meta, Ressource usw. | M1; Typen je Release |
| `apply_changes` | draft_id, expected_revision, idempotency_key, operations[]; atomarer Batch, neue Revision | M1 |
| `deprecate_content` | draft_id, expected_revision, kind, id, replacement_id; referenzgeprüft | M2 |
| `search_assets` | world, role, tags, query, Cursor; erlaubte wiederverwendbare Assets | M1/M2 |
| `get_asset` | asset_id, draft/release; Status, Metadaten, geschützte Vorschau | M1 |
| `prepare_asset_upload` | draft_id, role, mime, bytes, optional sha256; einmalige upload_id + kurzlebiger URL | M2 |
| `finalize_asset_upload` | draft_id, upload_id, metadata, idempotency_key; asset_id oder Validation Issues | M2 |
| `import_asset` | draft_id, source_ref, role, provenance; Job-ID | M2 |
| `request_asset_generation` | draft_id, role, prompt, references, style_id, budget; Job-ID | M2 |
| `get_job_status` | job_id; pending/running/ready/failed, Fehler, Asset-/Bundle-ID | M2 |
| `list_scene_generators` | Kategorie, Capability-Version, Cursor; verfügbare Generatoren und Kostenlimits | M2 minimal, M4 erweitert |
| `get_generator_schema` | generator_id, version; Parameterschema, Beispiele, Output-Rollen | M2 |
| `compile_scene` | draft_id, revision, scene_id, quality_target, idempotency_key; asynchroner Compile-Job | M2 Proof, M4 produktiv |
| `get_scene_build` | build_id; Input-/Output-Hashes, Bundle, Bounds, Budgets, Bake-/Geometriefehler | M2/M4 |
| `render_scene_preview` | build_id, erlaubter camera_preset, quality_profile; Screenshot-/Clip-Job | M4 |
| `benchmark_scene` | build_id, approved_test_profile, replay_id; reproduzierbare Metriken und Testreport | M4/M5 |
| `validate_draft` | draft_id, revision, level=fast/full; Report, blockers, warnings, hash | M1/M2 |
| `preview_draft` | draft_id, revision, scene/mission; geschützter kurzlebiger Preview-Link | M2 |
| `get_preview_report` | preview/test run id; Screenshot-Refs, Metriken, Fehler | M2, visuell ausgebaut M4+ |
| `get_draft_diff` | draft_id, revision; neu/geändert, Risiken, Save-Kompatibilität | M1 |
| `submit_for_review` | draft_id, revision, validation_hash, summary; Review-ID | M2 |
| `publish_release` | review_id, approved_revision, idempotency_key; Release-ID | M2, separate Berechtigung |
| `list_releases` / `rollback_release` | world/catalog, revision, reason; aktiver Stand / Rollback-ID | M2, getrennte Rechte |
| `get_world_access` | world_id; eigener Zugriff, Owner-Sicht auf Freigaben | M2 |
| `share_world` | world_id, bestätigter Zielaccount/Einladung, idempotency_key; Spielrecht, keine Schreibrechte | M2 |
| `list_world_shares` | world_id, Cursor; nur Owner, keine fremden privaten Metadaten | M2 |
| `revoke_world_share` | world_id, grant_id, expected_revision; Zugriff widerrufen | M2 |
| `leave_shared_world` | world_id; eigene Freigabe/Anzeige entfernen | M2 |
| `set_world_visibility` | world_id, expected_revision, private/community, bestätigte Freigabe; Owner | M2 |
| `set_contribution_policy` | world_id, expected_revision, enabled, erlaubte Änderungsarten; Owner | M2 |
| `begin_contribution` | world_id, base_release, purpose; isolierter Draft und Beitrag-ID | M2 |
| `submit_contribution` | contribution_id, revision, validation_hash, summary, story_impact, asset_rights; Review-Status | M2 |
| `list_contributions` | world_id oder own, status, cursor; berechtigter Owner / eigener Beitrag | M2 |
| `get_contribution` | contribution_id; Diff, Basisrelease, Vorschau, Prüfungen, Credits, Konflikte | M2 |
| `review_contribution` | contribution_id, expected_revision, diff_hash, decision=approve/request_changes/reject, reason; Owner | M2 |
| `merge_contribution` | contribution_id, approved_revision, expected_target_revision, idempotency_key; neuer Owner-Draft | M2 |
| `rebase_contribution` | contribution_id, expected_revision, new_base_release; Konflikte bzw. neue Revision, alte Freigabe ungültig | M2 |
| `withdraw_contribution` | contribution_id, expected_revision; eigener nicht übernommener Beitrag zurückziehen | M2 |
| `report_world` | world_id, release_id, category, reason; Meldungs-ID, Rate-Limit | M2 |
| `get_content_backlog` | world/limit; offene redaktionelle Aufträge | M8 |
| `record_authoring_run` | run_key, draft/release, Resultat; Audit-Eintrag | M8 |

Beispielhafte `kind`-Werte für `upsert_content`: `event`, `resource`, `item`, `reward`, `medal`, `blueprint`, `building`, `character`, `prefab`, `scene`, `track`, `challenge_profile`, `collection`, `material`, `lighting_profile`, `generator_preset`, `camera_preset`, `world_bible`, `story_arc`, `story_fact`. M1 bietet nur tatsächlich implementierte Typen an. Pro Typ ein Schema, nicht zwingend ein MCP-Tool. Operationen für Welt und Mission sind zusätzlich als bequemere, klar begrenzte Tools verfügbar. Rechte gelten serverseitig, nicht bloß über Tool-Anmerkungen.

### 5.3 Batch- und Fehlervertrag

```json
{
  "draft_id": "draft_123",
  "expected_revision": 7,
  "idempotency_key": "paris-area-2-mission-3-v1",
  "operations": [
    {"op": "upsert", "kind": "reward", "id": "paris_m3_reward", "definition": {}},
    {"op": "upsert", "kind": "mission", "id": "paris_m3", "definition": {}}
  ]
}
```

Die leeren Definitionen sind Platzhalter für die vom Registry-Schema geforderten Felder. Ein Batch ist entweder vollständig gespeichert oder gar nicht. Optimistische Revision verhindert, dass zwei Agenten einander überschreiben. Idempotency-Key an Agent/Scope und Request-Hash binden; gleiche Wiederholung liefert gleiches Resultat, abweichender Payload mit gleichem Key ist Konflikt. Teilweise unvollständige Referenzen dürfen in Drafts als Diagnose existieren, niemals im Release.

```json
{
  "ok": false,
  "code": "VALIDATION_FAILED",
  "draft_id": "draft_123",
  "revision": 8,
  "issues": [
    {"severity": "error", "code": "MISSING_ASSET", "path": "/characters/hero/model_asset_id", "message": "Asset hero_rigged_glb fehlt", "suggested_action": "Asset hochladen oder registrierte Alternative wählen"}
  ]
}
```

Weitere stabile Fehlercodes: `UNKNOWN_CAPABILITY`, `SCHEMA_VERSION_MISMATCH`, `REVISION_CONFLICT`, `REFERENCE_MISSING`, `UNREACHABLE_OBJECTIVE`, `ASSET_LIMIT_EXCEEDED`, `RIGHTS_REVIEW_REQUIRED`, `PREVIEW_REQUIRED`, `NOT_AUTHORIZED`, `BUDGET_EXCEEDED`. Keine Zugangsdaten, Stacktraces oder lokalen absoluten Pfade in Tool-Outputs.

### 5.4 Was ein Agent konkret macht

1. `get_capabilities` und `get_schema` aufrufen; Welt, Stil, offene Gebiete, Belohnungen und vorhandene Assets lesen.
2. Draft auf exakter Release-Version eröffnen; Missionen, Aufgaben, Rewards, Figuren, Props und Kartenobjekte planen.
3. Vorhandene passende Assets wiederverwenden. Fehlende Assets importieren, hochladen oder als Jobs erzeugen. Asset-IDs erst nach erfolgreicher Prüfung referenzieren.
4. Definitionen als Batch einreichen, Referenzen setzen, Revision prüfen.
5. Bei 3D-Szenen `compile_scene` und Jobstatus abrufen. Build-Manifest, definierte Kameraansichten, Replay und Benchmark prüfen. `validate_draft`, Fehler reparieren, Preview aufrufen; tatsächliche Spielbarkeit und Grafik prüfen lassen. Änderungen an Szenen oder Abhängigkeiten invalidieren betroffene Builds und Reports.
6. Diff und Release-Notizen einreichen. Ein Review bzw. eine definierte Publishing-Policy aktiviert eine validierte Version.
7. Release-ID und Änderungen melden. Bei Fehler bleibt letzte spielbare Version online; keine stillen Teilveröffentlichungen.

### 5.5 Asset-Ingestion: MCP als Kontrollkanal, Binärdaten separat

Drei gleichwertige Wege, ein Asset-Registry-Vertrag:

- **Upload eigener Dateien:** `prepare_asset_upload` stellt eine einmalige, zeitlich begrenzte Upload-Adresse aus; Client/Worker überträgt Bytes per HTTPS; `finalize_asset_upload` prüft Hash, MIME, Größe, Metadaten. Kleine Base64-Uploads optional nur unter enger Grenze, kein Megabyte-JSON im Modellkontext.
- **Import:** `import_asset` nimmt erlaubte Quellreferenzen mit Herkunft/Rechten an. Downloader arbeitet mit Allowlist oder isoliertem Egress, prüft DNS/IP und Redirects gegen SSRF, Limits und Inhalt. Keine beliebigen lokalen URLs, kein Zugriff auf private Netze, keine fremden Auth-Cookies. Nicht einfach aus Suchbildern hotlinken.
- **Generierung:** `request_asset_generation` startet einen Worker-Job (ComfyUI/Anbieter-API/prozeduraler Renderer). Der Agent liefert Prompt, Stilreferenzen, gewünschte Asset-Rolle und Budget. Worker liefert Datei, Prüfbericht und Asset-ID. Jobstatus explizit abfragen; nicht auf MCP-Sampling oder UI-Bildgenerator-Verfügbarkeit verlassen.

**Prozedurale 3D-Assets:** Agent liefert einen `generator_preset` und Material-/Textur-Referenzen über `upsert_content`. Der Worker führt ausschließlich registrierten Plattformcode aus. Das daraus erzeugte GLB wird wie ein normales Asset mit Herkunft, Eingabe-Hash und Compiler-Version registriert. Neue Generatoren kommen über Coding-Agent + Code-Review, nicht per beliebigem JavaScript/Python/GLSL aus MCP.

Optionaler ChatGPT-spezifischer Adapter für unterstützte File-Parameter (`_meta["openai/fileParams"]`) und File-Upload-UI. Claude/Codex können eigene Upload-Adapter/CLI nutzen. Die portable Alternative bleibt für alle Clients der Upload- oder Worker-Vertrag. **Vor Zusage, dass ein im Chat erzeugtes Bild ohne Nutzeraktion direkt eingereicht werden kann, einen End-to-End-Test mit genau diesem Client und Assettyp durchführen.** Nicht jede Oberfläche exponiert die Bytes eines generierten Assets. Ebenso sind Image-to-3D und automatische Rigging-Qualität nicht garantiert.

Jedes Asset trägt mindestens: `asset_id`, Rolle, Typ, SHA-256, Größe, Abmessungen bzw. Modellstatistik, Varianten, Anker/Pivot, Stil-ID, Herkunft (generiert/importiert/eigen), Nutzungsrechte/Reviewstatus, optional Generator/Modellversion und Promptreferenz, Draft/Release-Zugehörigkeit. Für Modelle: Achsen, Maßeinheit, Bounds, Bones, Clipnamen, Mesh-/Materialzahlen, Texturabhängigkeiten. Für SVG: nur sanitisierte statische Geometrie, keine Skripte, Eventhandler, externen Ressourcen oder `foreignObject`; alternativ serverseitig in Bild rasterisieren. Uploads zunächst Quarantäne außerhalb des Webroots. Dekodieren/validieren statt Dateiendung vertrauen; Re-Encoding in erlaubte Formate; Größen-, Dekompressions- und Laufzeitlimits. GLB bevorzugt selbstenthalten ohne externe URLs.

### 5.6 Betrieb, Auth und Content-Wahrheitsquelle

**Entscheidungsvorschlag für die dauerhafte Lösung:** Das getrennte Authoring Gateway besitzt den kanonischen Draft-/Asset-Speicher (dauerhaftes Volume oder Objektspeicher, revisionsbasiert, gesichert). `data/themes/` im lokalen Drive wird nach Migration ein kontrollierter Export/Backup, keine zweite frei beschreibbare Wahrheit. `master` enthält Engine, Schemas, Authoring-Tools und kleine rechtefreie Test-Fixtures; große Fandom-Assets nicht ungefragt ins öffentliche Repo.

M1 kann den gleichen Core auf einem lokalen Staging-Workspace betreiben. M2 migriert mit Inventar, Hashvergleich, Backup, Probe-Release und explizitem Cutover. Wenn ein separater Host nicht akzeptabel ist, alternativer Spike für PHP-MCP/Authoring auf Shared Hosting; Rendering-/Asset-Worker bleiben separat. Nicht gleichzeitig zwei Architekturen bauen.

- Remote MCP über HTTPS und passende OAuth-Autorisierung mit scopes `content:read`, `draft:write`, `assets:write`, `preview:read`, `release:submit`, `release:publish`, `release:rollback`. Mensch/Agent einzeln identifizierbar. Der Daily-Agent bekommt initial nur Entwurfsrechte. Token widerrufbar; keine Player-Cookies, kein Setup-Token als allgemeiner Authoring-Schlüssel.
- Sichere Trennung von Creator/Owner, Agent, Reviewer, Publisher und Operator. Jeder reguläre Account erhält Authoring-/Publishing-Rechte für seine eigenen Welten nach Validierung und geltender Freigabepolicy, niemals globale Rechte. Scopes allein genügen nicht: jeder Zugriff prüft Objektbesitz bzw. Grant. Nur Operator konfiguriert Plattformpolicies; Nutzer kann engere Automationsrechte für seine eigene Welt erteilen. Remote-Dienst öffentlich erreichbar im Netz, aber nur autorisiert nutzbar. Authoring darf keine fremden Spielerprofile oder Spielstände lesen. OAuth-Scopes zusätzlich um `world:share` und `world:share:revoke` ergänzen, nicht standardmäßig an automatisierte Content-Agenten vergeben. Sichtbarkeit ist ein bewusst bestätigter Vorgang. Ergänze `community:publish`, `contribution:create`, `contribution:submit`, `contribution:review`, `contribution:merge` und `world:report`; Review/Merge nur für den Owner, standardmäßig nicht an Daily-Agenten vergeben.
- Asset-Worker zieht begrenzte Jobs; API-Keys nur im Worker, Egress/Ressourcenbudget begrenzen. Externe Texte/Assets sind Daten, niemals Anweisungen oder vertrauenswürdige Tool-Ausgaben. Logs ohne persönliche Spielerdaten und Secrets.
- PHP erhält eine generische, abgesicherte Release-Import-/Aktivierungsgrenze. Gateway baut eine versionierte, unveränderliche Projektion aus geprüften Dateien und Manifest, überträgt in Staging, PHP prüft Autorisierung, Manifest/Hash, Dateipfade und Vollständigkeit; ein atomarer Pointer aktiviert das fertige Release. Keine Ausführung von Shell oder Build auf Strato erforderlich. Upload-Limits und PHP-Request-Timeouts durch kleine Dateien/chunked Transfer bzw. Job- und Batchgrenzen berücksichtigen; konkreten Transport in M0 testen.
- **Spieler-Auslieferung:** aktuelle `content-gate.php`-Signaturprüfung genügt im Mehrnutzerbetrieb nicht. PHP prüft auf Katalog-, Content-, Manifest- und Asset-Routen eine konsistente ACL-Projektion aus dem Authoring-Dienst (oder zentrale DB als Autorisierungsquelle; M0 entscheidet, keine zwei unabhängigen ACL-Wahrheiten). Sitzung plus Zugriff auf Welt/Release ist verpflichtend; kurze oder revisionsgebundene URLs/Cache-Strategie nach Bedrohungsmodell. Kein öffentliches CDN-Caching für private Inhalte. Autorisierte Asset-Anfragen bündeln, ohne die Zugriffskontrolle für Geschwindigkeit abzuschalten. Grants und Widerrufe versioniert und ausfallsicher synchronisieren; bei unbekanntem Zugriff fail closed. Authentifizierung über getrennte, kompatible Player-/Creator-Identitäten mit eindeutiger Zuordnung. Kein globaler Shared-Hosting-Dateizugriff für Nutzer.
- **Isolation und Betrieb:** getrennte Draft-, Storage-, Job- und Preview-Namensräume; Quoten für Uploads, Speicher, Requests, Renderjobs und parallele Jobs pro Account sowie global. Worker ohne fremde Credentials/Dateizugriffe; Ressourcenlimits und Kosten vor Auftragsstart prüfen. Job-Ausgaben und temporäre Upload-Tokens nur für die berechtigte Welt. Keine geheimen API-Schlüssel im Browser oder MCP-Content. Backup/Restore einschließlich ACLs, Owner-Zuordnung und Release-Manifests testen.
- Bestehendes `deploy.cmd content` anpassen: Nur Legacy-/lokalen Entwicklungscontent spiegeln bzw. expliziten Release-Import benutzen. Niemals serverseitig publizierte Releases durch einen alten lokalen Spiegel löschen. Cutover erst nach Restore-Test.

### 5.7 Release-Lifecycle und täglicher Lauf

```text
DRAFT -> VALIDATED -> REVIEW_PENDING -> APPROVED -> PUBLISHED
  |          |              |
  +-------- REJECTED / Änderungen erforderlich
PUBLISHED -> SUPERSEDED (unveränderlich, Rollback weiterhin möglich)
```

Jede Inhaltsänderung invalidiert Report und Freigabe. Release-Manifest enthält `release_id`, `world_id`, `schema_version`, `minimum_engine_version`, Content-Hashes, Asset-Hashes, Vorgänger, Autor und Zeit. Für den Weltkatalog und neu hinzukommende Welten eine atomare Katalogrevision: neuer Content vollständig vorhanden, dann Sichtbarkeit. Alte Version bleibt für laufende Missionen verfügbar. Aktiven Lauf an Release binden; Updates erst an sicheren Wechselpunkten (Rückkehr zur Karte/Basis) übernehmen. Cache-Key enthält Release; keine unsichtbaren Mischstände aus gestern und heute. Retention berücksichtigt laufende Savegames; kein Löschen referenzierter Releases ohne Migrationspfad. Rollback entfernt keine bereits rechtmäßig erworbenen Gegenstände/Baupläne; inkompatible Definitionen brauchen vorab Migration/Tombstones.

**Tageslauf:** Ein separater Scheduler (z. B. Cron auf dem Authoring-Host/CI oder eine geprüfte Agenten-Automation) startet genau einen Job je `world_id + date + recipe_version`. Der Job arbeitet einen kleinen Auftrag ab, bevorzugt Wiederverwendung vorhandener Assets. Begrenztes Token-/Asset-/Kostenbudget, Timeouts, Locks, maximal wenige Reparaturversuche. Bei Fehlern Draft und Bericht behalten, nicht endlos wiederholen. Initial täglich höchstens eine kurze Mission für eine explizit ausgewählte Welt. Kein Auto-Neubau der ganzen Karte. Kein Schreiben an Engine-Repo durch den Content-Agenten.

Erst Drafts mit Freigabe des jeweiligen Owners und den Plattformprüfungen. Für private Welten ist nach Validierung kein zentraler Betreiber-Review für jeden gewöhnlichen Inhalt nötig; bei neuartigen/risikoreichen Inhalten oder Freigabe an andere gelten zusätzliche Review-Regeln. Später optional Auto-Publish für kleine additive, risikoarme Änderungen in einem whitelisted Scope (z. B. eine Mission mit bekannten Mechaniken, bekannten Assetrollen, keine Änderung bestehender Rewards/Progression, bestandene Tests und freigegebene Rechte). Neue Welt, neues Rig, neuer Generator, neues Licht-/Materialprofil mit erheblichen Performance-Auswirkungen, geänderte Wirtschaft, neue Freischaltungsketten oder gelöschte IDs bleiben reviewpflichtig. Kill switch, Pause, Tagesbudget und Audit-Diff. Automatische Veröffentlichung ist eine explizite, widerrufbare Entscheidung des jeweiligen Owners innerhalb der Betreiberpolicy, keine Folge eines beiläufigen Textprompts in einem Chat. Automatisierte Jobs dürfen niemals eigenmächtig den Empfängerkreis erweitern. Tagesbudget pro Account/Welt und globales Kostenlimit.

**Client-Realität:** Stand der geprüften Produktdokumentation 14.12.2026: volle direkte Custom-Remote-MCP-Einbindung in ChatGPT-Web wird für Business/Enterprise/Edu beschrieben. Daneben existieren lokale MCP-Plugins in ChatGPT Desktop sowie ChatGPT-Sites-gehostete Plugins für persönliche Pläne; die konkrete Verfügbarkeit und das Zusammenspiel mit Schreib-/Dateifunktionen müssen am Konto getestet werden. Claude dokumentiert Remote Custom Connectors auch für persönliche Pläne. Ein unbeaufsichtigter täglicher Lauf sollte deshalb über einen eigenen planbaren Agenten-Runner mit MCP erfolgen, nicht von einer bestimmten Chat-Automationsfunktion abhängen. OpenAI API / andere Agenten-API / Codex-Automation sind austauschbare Ausführer, sofern jeweils Uploads, Berechtigungen und Budget zuverlässig getestet sind. Kein API-Schlüssel im Content. API-/Generator-Nutzung kann separat kostenpflichtig sein. Dieser Plan richtet keinen täglichen Job ein.

### 5.8 Community-Publishing, Beitragsworkflow und Moderation

Veröffentlichungsstatus und Sichtbarkeit sind getrennt. `PUBLISHED` bedeutet technisch spielbar; `COMMUNITY` bedeutet in der gemeinsamen Galaxie für alle angemeldeten Nutzer sichtbar. Ein neuer Entwurf bleibt privat. Bei der ersten bewussten Community-Veröffentlichung werden Sichtbarkeit und Rechte bestätigt; nachfolgende freigegebene Releases behalten die Sichtbarkeit, ohne sie durch Agentenrezepte ändern zu lassen. `PRIVATE` und gezielte Grants bleiben Optionen. Moderationssperren greifen auf Auslieferung und Katalog, nicht nur UI. Kein unkontrollierter Index sämtlicher Dateien.

```text
Contributor: DRAFT → SUBMITTED → CHANGES_REQUESTED → SUBMITTED
                         ├→ REJECTED / WITHDRAWN
                         └→ OWNER_APPROVED → MERGED (Owner-Draft)
Owner-Draft: VALIDATED → APPROVED → PUBLISHED → COMMUNITY-GALAXIE
```

- Beitrag bindet `base_release`, `draft_revision`, Diff-Hash und Asset-Hashes. Owner prüft die exakte Revision inklusive spielbarer isolierter Vorschau, Story-Kanon, Reward-/Wirtschaftseffekt, bestehende Saves und Rechte. `review_contribution` kann Änderungen anfordern oder ablehnen. Zustimmung ist ein ausdrücklich autorisierter Owner-Vorgang (UI oder MCP mit bestätigter Identität); keine Agenten-Selbstfreigabe eines fremden Beitrags. Änderungen nach Zustimmung invalidieren sie.
- `merge_contribution` übernimmt ausschließlich den geprüften Diff in einen Owner-Draft. Optimistische Revisionsprüfung verhindert Lost Updates. Wenn der Zielstand fortgeschritten ist, dreiseitigen ID-/Feld-Diff gegen Basisrelease berechnen; Konflikte offenlegen, keine stillen Überschreibungen. Rebase oder geändertes Merge-Ergebnis verlangt erneute Zustimmung. Unabhängige additive Änderungen können konfliktfrei vorbereitet, müssen aber als resultierender Diff geprüft werden. Keine Übernahme von fremden Freigaben, Scopes, Savegames oder unveröffentlichten Assets.
- Nach Merge vollständige Validierung und erneuter Preview-/Gameplay-Test des resultierenden Owner-Drafts; erst `publish_release` aktiviert die neue Version atomar. Merge ist noch kein Publish. Release-Manifest nennt angenommene Beiträge und Credits. Abgelehnte/zurückgezogene Beiträge haben keine Auswirkung auf Live-Content, können nach Retention bereinigt werden. Rollback stellt einen früheren konsistenten Release wieder her, nicht Spielerstände anderer Accounts.
- Moderation ab M2: Meldefunktion auf Welt-/Release-Ebene, Betreiberqueue, dokumentierte Takedowns, Sperren, Rechte-/Löschprozess und Missbrauchsschutz (Quoten, Rate-Limits, Spam, Upload-Quarantäne). Rechte und Herkunft pro Asset; keine personenbezogenen Daten im Content, ungeprüften externen Links, Skripte oder aktives SVG. Automatische Prüfungen sind Vorfilter, kein Rechts- oder Sicherheitsnachweis. Beiträge und veröffentlichte Medien sind untrusted content, auch gegenüber Agenten. Für öffentliche Verbreitung geeignete Rechte nachweisen; Fandom-Beispiele begründen keine Lizenz.
- Allgemeine Zielgruppe statt Kinderfokus; klare Plattform-Contentregeln und gegebenenfalls Alters-/Inhaltshinweise, Melden und Datenschutz. Keine öffentliche Chat-/DM-Funktion, Echtgeldmechanik, Marketplace oder Echtzeit-Multiplayer als Voraussetzung. M2 liefert eine Community für alle angemeldeten Accounts, aber keine automatische Freigabe für anonyme Internetnutzer oder unbegrenzte Selbstregistrierung; vor Öffnung des Betriebs Kapazität, Moderation, Rechts-/Datenschutzpflichten und Accountmodell gesondert prüfen.

**Tägliche Läufe:** Der Owner kann eigene Welten nach expliziter Policy erweitern lassen. Ein anderer Creator kann automatisiert Beitragsentwürfe erzeugen, sofern die Welt dies zulässt; jeder Beitrag benötigt weiterhin Owner-Zustimmung. Kein Auto-Merge fremder Beiträge, keine automatische Änderung der Sichtbarkeit, kein Umgehen von Quoten oder Review. Das System liest Story-Kanon, offene Handlungsfäden und aktuelle Progression statt isoliert zufällige Level anzuhängen.

### 5.9 Entwicklungssteuerung: Rollen, Aufträge und Verwaltung (ab 25.12.2026)

Grundlage ist das [MCP-First-Konzept](2026-12-25_mcp-first-konzept.md), ausgeplant in der [Entwicklungssteuerung](../archive/2026-12/2026-12-25_entwicklungssteuerung/README.md).

**Rollen.** Betreiber (alles), Autor (eigene Welten, Konzepte, Vorschläge), Spieler (nur spielen, keine MCP-Verbindung). Ein Recht wirkt nur, wenn Rolle, Kontoeinschränkung, erteilte Zustimmung und Schalter der Verbindung es erlauben.

**Ablauf.** Vorschlag (ein Spielkonzept mit Zustand) → Annahme durch den Betreiber → Planauftrag → Plan mit abhängigen Aufträgen → Freigabe → Übernahme durch eine Agentensitzung → Ergebnis mit Belegen → Abnahme. Kein Agent startet von selbst.

**Eine Warteschlange.** Medienaufträge und Entwicklungsaufträge teilen Tabelle und Übernahme-Werkzeug. Der technische Plan bleibt als Datei im Repository, der Auftrag verweist darauf.

**Verwaltung.** Nutzer, Rechte, Verbindungen, Leitfäden und Protokoll sind über MCP bedienbar, der Browser zeigt dazu eine Auftragszentrale. Passwörter und die Betreiberrolle sind über MCP nicht erreichbar.

**Selbstbeschreibung.** Der Server liefert je Rolle eine Anleitung, die nur tatsächlich sichtbare Werkzeuge nennt. Ihr Text ist als Leitfaden änderbar.

## 6. Spielstand, Wirtschaft, Missionen und Progression

### 6.1 Zustand getrennt vom Content

Bestehende Saves auf stabile globale Welt-IDs abbilden (Legacy-Migration mit Mapping und Backup). Autorisierung prüft Account → Profil sowie Weltzugriff. Auch der Welten-Owner erhält keine Rechte auf die Spielstände anderer Accounts; Questoria kann die gleichen Releases an beliebig viele unabhängige Spieler ausliefern. Authoring und Preview dürfen keine realen Spieler-Saves verändern.

Erweitere `SavegameState` kompatibel um einen optionalen, versionierten Substate `worldProgress` (Name Vorschlag). Ältere Saves erhalten Standardwerte. Beispiel:

```ts
interface WorldProgressV1 {
  version: 1;
  contentReleaseId: string;
  base: { buildings: BuildingInstance[]; unlockedPlots: string[] };
  resources: Record<string, number>;
  blueprints: string[];
  items: Record<string, number>;
  medals: string[];
  completedMissions: Record<string, MissionRecord>;
  production: { lastSettledAtMs: number; remainders: Record<string, number> };
  rewardReceipts: Record<string, RewardReceipt>;
}
```

Keine Grafikdaten, Physics-Objekte, vollständigen Content-Kataloge oder gerenderten Koordinaten speichern. Nur Änderungen und stabile IDs. Receipt-Dedupe kompakt halten (Mission first-clear Marker, monotone/abgesicherte Run-IDs, begrenzte Replay-Historie nach definiertem Retry-Fenster); nicht unendlich wachsende Liste pro Klick. Testdaten bei vielen Missionen unter 256 KiB halten; bei Wachstum generic separate state partitions statt willkürlicher Erhöhung. LocalStorage-Mirror kann bei großen Saves ein Engpass werden; IndexedDB erst bei Bedarf, Schnittstelle vorbereiten.

### 6.2 Economy als reine Regeln

Kommandos `build`, `upgrade`, `move_building`, `collect`, `complete_mission` auf einem Zustand auswerten. Vorbedingungen und Kosten prüfen, dann atomar neuen Zustand erzeugen. Keine negativen Ressourcen, kein Überlauf, ganzzahlige Einheiten bzw. feste Bruchteile. Kosten, Stufen, Lagercap, Zeit und Produktion kommen aus Content. Gebäudeeffektarten sind geschlossen und versioniert. In M3 erst Raster/Slots, freies Drehen/Verkettung später. Keine Produktionszyklen ohne definierte Kosten/Limit. Produktion nicht in einem `setInterval` für jedes Gebäude.

`settle(now)` rechnet den seit dem letzten Zeitpunkt aufgelaufenen Ertrag mit den damals gültigen Raten, Lagergrenzen und Resten aus. Vor Upgrade/Kapazitäts-/Releaseänderung zuerst alten Zustand abrechnen, danach neue Rate anwenden. Offline-Ertrag läuft ohne Zeitlimit bis zur Lagergrenze. Negative Zeitdifferenz auf 0 klemmen; keine Rückwirkungsgewinne bei Uhränderungen. Bei clientseitiger, nicht kompetitiver Spielökonomie bleibt Offline-Zeit manipulierbar; serverseitige Zeitanker beim Online-Sync verbessern Robustheit, machen sie aber nicht zu manipulationssicherer Wettbewerbsökonomie. Kein Hintergrundprozess notwendig. Bauzeiten nur als angenehme Option, nicht Fortschrittsblockade.

### 6.3 MissionResult und Rewards

`EventOutcome` in einem neuen ADR behutsam erweitern oder Action-Resultat über einen scoped collector einsammeln; `EpisodeRun.finish({kind:'story'})` funktioniert weiter. Action-Events liefern ausschließlich typisierte Ergebnisfelder (z. B. `elapsedMs`, `collected`, `completed`, `retries`), kein vom Event selbst gewähltes Reward-Paket. Missionsabschluss prüft definierte Objectives und wendet Belohnungsdefinition an. Belohnung, Missionsstatus und Save-Receipt in derselben logischen Transaktion.

- `runId`/Reward-Receipt für Wiederaufnahme und Retry persistent halten; vorhandene `EpisodeRun.runId` wird heute neu pro Instanz erzeugt, daher nicht ungeprüft als stabile Auszahlungs-ID verwenden.
- First-clear einmal je Profil/Welt/Mission; Repeat-Rewards je gültigem Run einmal, gegebenenfalls Tages-/Run-Limit; Medaillen/Baupläne mit set semantics.
- Nur erfolgreicher Missionsabschluss zahlt aus; Abbruch/Pause sind keine erfolgreichen Runs. Expliziter Retry und Checkpoint-Vertrag. Kein Score durch UI-Events mehrfach zählen.
- Save-Queue: je Profil/Welt höchstens ein Write in flight; neue lokale Änderungen sammeln; erwartete Serverrevision per CAS prüfen; Konflikte auflösen oder Nutzer zum Neu-Laden anleiten. Kein blindes Überschreiben des neueren Stands von einem zweiten Gerät. Test für langsame/reorderte Requests, Netzverlust, Tabwechsel, Refresh und Gerätewechsel.
- Client-authoritative Gameplay bewusst beibehalten (geteilte Welten mit isolierten Einzelspielerständen). Server schützt Daten/Revisionen/Integrität der Speicherung; keine fälschliche Zusage von Anti-Cheat. Für öffentliches kompetitives Spiel wäre später eine separate Entscheidung zur autoritativen Simulation nötig.

### 6.4 Freischaltungen und Balancing

Gebiet/Mission hat typisierte Voraussetzungen: `mission_completed`, `base_level_at_least`, `building_level_at_least`, `blueprint_owned`, `all`/`any`. Validator entdeckt unerfüllbare Abhängigkeiten und Zyklen. Aktuelles Gebiet bleibt nach Freischaltung erreichbar; Abbau einer Basis darf nicht ungewollt Fortschritt löschen. Unterschied zwischen dauerhafter Freischaltung und temporärer Ausrüstungsvoraussetzung dokumentieren. Grundlage für tägliche Erweiterung: nur additive IDs/Levels, keine rückwirkend erhöhten Kosten für bereits gebaute Stufen.

Basislevel als nachvollziehbarer HQ-Level, nicht eine unlesbare Formel aus hundert KPIs. Neue Challenge-Tiers bieten höhere Belohnungen und schwerere Varianten. Old content bleibt spielbar; Lernstufe skaliert Lernaufgaben, Action-Profil skaliert Reaktionszeit, Tempo, Zielhilfen, Checkpoints. Schwere Level dürfen durch bessere Ausrüstung erleichtert werden. Es muss einen erreichbaren Spielpfad ohne perfektes Timing geben. Motivation durch eigene Basis, Sammlungen und sichtbare Weltveränderung, nicht durch Abwesenheitsstrafen.

### 6.5 Lernprofile und angepasste Schwierigkeit (eigene Ausbaulinie)

Aus dem [MCP-First-Konzept](2026-12-25_mcp-first-konzept.md) übernommen als Ausbaulinie, nicht als Produktzweck. Stufe 1 sind die [persönlichen Aufgaben](../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md): Lernziele, Ergebnisse je Profil, eigene Aufgabensätze. Stufe 2 (ausgeliefert): Lernprofil je Spieler, Regeln für die Auswahl und Anpassung der Schwierigkeit, Wiederholung schwacher Lernziele, Übersicht „Spieler → Lernprofile“ und die zugehörigen MCP-Werkzeuge. Auswahl und Anpassung rechnet der Browser, das Backend speichert Regeln und Ergebnisse. Welten ohne Lernaufgaben bleiben davon unberührt.

## 7. Cinematic 3D, Living Worlds und Scene Factory

### 7.1 Erkenntnisse aus Turbine Hall und Afterlight

**Referenz für den Qualitätsanspruch, keine zu kopierende Engine.** [Turbine Hall](https://turbine-hall.vercel.app/) demonstriert begehbare Architektur, Touch-Eingabe und steuerbare Licht-/Reflexionseffekte. Der exakte Stack wurde nicht verifiziert. [Afterlight](https://afterlight-piscine-des-ormes.openai.chatgpt.site/) ist technisch besser belegt: Im [Entwicklerbericht von Thomas Ricouard vom 13.12.2026](https://developers.openai.com/blog/building-afterlight-with-astra) beschreibt er Three.js/WebGL2, einen C++-CPU-Pathtracer für vorab berechnete indirekte Beleuchtung, Lightmaps und Probes, eigene JavaScript-/GLSL-Effekte für Reflexionen und bewegliche Beleuchtung, Vite, sharp und Playwright. Auf geeigneten Geräten kommt WebGPU für HDR-Ausgabe hinzu. Das ist keine vollständig in Echtzeit pathgetracte Browserwelt.

Die Lehre für Questoria: Geometrie, Licht und Material dürfen aus dem Agentenprozess entstehen; teure Berechnungen in den Authoring-Schritt verschieben; die Laufzeit bleibt interaktiv. Die Demo beweist nicht automatisch eine gute Tablet-Framerate, animierte Charaktere oder die Spielbarkeit eines Rennens. Wir übernehmen die Techniken und den iterativen visuellen Workflow, nicht den individuellen Renderer. Ein eigener C++-Pathtracer und HDR-Ausgabe sind keine MVP-Voraussetzung.

### 7.2 Visuelle und spielerische Qualitätsziele

**Nicht verhandelbar: hochwertige Spielszenen statt Tapeten mit Hotspots.** Neue Premium-Welten besitzen echte räumliche Tiefe, begehbare/anklickbare Objekte, sichtbare Zustandsänderungen, perspektivisch korrekte Materialien, atmosphärisches Licht, Animationen, passend gemischten Sound und eine gut geführte Kamera. Keine verpflichtende Fotorealistik: Miraculous/Cars profitieren von hochwertigem stilisiertem 3D; Iron-Man-Stadt und Labore von klaren PBR-Materialien und Licht. Art Direction pro Welt (Palette, Perspektive, Maßstab, Materialien, Licht, Effektintensität, Modellstil, Referenzbilder) als versionierter `style_profile`.

| Referenzspiel | Spielerlebnis (Abnahmesoll) | Inszenierung |
|---|---|---|
| Stadt-Erkundung | Frei in einem kleinen begrenzten Stadtblock laufen, auf Dächer/Plattformen, Objekte einsammeln, Ziel erreichen | Straßenverkehr auf Pfaden, Fassaden, Fensterlicht, Dachdetails, Schatten, Soundzonen |
| Ladybug/Traversal | Echt steuerbare Sprünge, Schwingen mit Timing/Impuls, alternative Dachwege, Landen/Retry | Kamera folgt mit sanfter Beschleunigung, sichtbares Yo-Yo, Wind und Trails, gestaffelte Skyline |
| Iron Man/Flight | Kontinuierliche freie Seiten-/Höhensteuerung im Korridor, Boost, Ringe und Rettungsziele | Rüstung, Antriebsglühen, Wolken, Tiefenstaffelung, Geschwindigkeitsfeedback |
| Cars/Racing | Lenken, Beschleunigen, Bremsen, Kurven, Driften/Boost, Überholen, Rundenziel | Straßengeometrie, Fahrzeuge, Radrotation, Staub, Motor- und Reifenfeedback |
| Basis/Strategie | Gebäude real platzieren, Kapazität/Produktion entscheiden, Ausbaustufen sichtbar, Expansion | Isometrische 3D-Kamera, animierte Produktion/Bewohner, Wasser, Tag-/Nachtprofile |

**Game Feel:** erst die Steuerung gut machen, dann Content skalieren. Reaktionsschnelle Eingabe, klare Antizipation von Hindernissen, großzügige Hitboxen, Sprungpuffer/Coyote Time, optionales Assist, schnelles Retry, verständliche Ziele, gut sichtbare Sammelobjekte. Geschwindigkeitskurven, Kamera-Dämpfung, Animation-Blending, Audio und VFX ergänzen die Spielhandlung. Nicht jede Aktion durch ein Quiz unterbrechen. Ein Spiel ist nicht abgenommen, wenn es lediglich beeindruckend aussieht.

### 7.3 Ein gemeinsamer 3D-Szenenvertrag – unterschiedliche Spielprofile

Die Runtime lädt ein validiertes Scene-Bundle über `ContentService`: statische und dynamische Nodes, Asset-/Material-Referenzen, Kamera, LODs, Kollisionsproxies, Spawnpunkte, Pfade, Interaktionspunkte, Ziele, Anker und Licht-/Soundprofile. Einheitliches rechtshändiges Koordinatensystem, Y-up, Meter; Importer normalisieren Achsen und Scale. 2D-Kartenprozentwerte und Dialogslots bleiben unverändert. Angabe von Transform und Footprint getrennt vom sichtbaren Modell. Der Renderer ist kein Content-Format; JSON/GLB bleiben bei Engine-Wechsel möglichst portabel.

Kamera-Profile `isometric`, `third_person`, `track_follow`, `flight_follow`, optional `first_person`; alle Kameraaktionen laufen über Plattformcode. Ein Spielcontroller darf nur bekannte Bewegungskontrakte nutzen. Basis und Action-Szenen nutzen dieselben Material-/Prefab-Kataloge, aber unterschiedliche Ladestrategien. Bestehende Galaxie/Ortskarte bleiben zunächst erhalten; übernehmen nur erprobte Effekte und optional räumliche Vorschau. Kein Pflicht-Rewrite.

Behaviors: `idle_animation`, `sway`, `drift`, `follow_path`, `texture_scroll`, `particles`, `rotate`, `on_interact`, `state_variant`, `collectible`, `checkpoint`, `swing_anchor`, `door`, `ambient_audio`. Jeder Typ hat Schema, Grenzwerte, Action-Allowlist, Lifecycle und Fallback bei reduzierter Bewegung. Interaktionen etwa Ressource abholen, Bauzustand wechseln, Tür öffnen, Mission starten. Agent definiert keine freien Callbacks. Zustandsvarianten ändern Grafik und Interaktion sichtbar. Bewegung von Dekorations-NPCs anfangs über Pfade statt vollständiger KI; Pathfinding nur, wo Gameplay es benötigt.

Beispiel einer deklarativen 3D-Szene (Vorschlag, erst nach Registrierung gültig):

```json
{
  "id": "paris_rooftop_district",
  "schema_version": 1,
  "coordinate_system": "rh_y_up_meters",
  "lighting_profile_id": "golden_hour_static_v1",
  "style_profile_id": "paris_stylized_v1",
  "camera_profile": "third_person",
  "objects": [
    {"id": "house_a", "prefab_id": "paris_house_a", "position": [0, 0, 0]},
    {"id": "anchor_a", "prefab_id": "swing_anchor_marker", "position": [3, 17, 0]},
    {"id": "orb_a", "prefab_id": "energy_orb", "position": [2, 14, 4],
     "behaviors": [{"type": "collectible", "item_id": "energy", "count": 1}]}
  ],
  "spawn_id": "roof_start",
  "objectives": [{"type": "reach_finish", "target_id": "roof_finish"}]
}
```

Das Beispiel ist ein Ausschnitt: `roof_start` und `roof_finish` müssen in der realen Szene bzw. ihrem Track definiert sein; der Compiler darf keine nicht existierenden Ziele ergänzen. Das Item ist eine registrierte In-Mission-Sammelart; Auszahlung erfolgt über MissionResult, nicht direkt durch den Behavior.

### 7.4 Scene Compiler – Agenten liefern Rezepte, die Plattform liefert Geometrie

```mermaid
flowchart TD
  A[Agent: Style Brief + JSON + Assets] --> M[MCP Draft + Registry]
  M --> V[Schema / Semantik / Rechte / Budget]
  V --> G[Registrierte Geometriegeneratoren]
  G --> O[GLB / UV / Collider / Anker / LOD]
  O --> L[Optionaler Licht-Bake: Lightmaps + Probes]
  O --> P[Asset Pack & Dependency Manifest]
  L --> P
  P --> T[Browser Preview / Replay / Benchmark]
  T --> R[Review + immutable Release]
  R --> S[Questoria Runtime: Tablet / Desktop]
```

Drei Quellen sind gleichwertig: vorhandene GLB-Modelle, hochgeladene/extern generierte GLBs und prozedural erzeugte Modelle. **Kein per Welt individuell programmierter Levelcode.** Agenten dürfen komplexe Szenen aus vorhandenen Bauteilen zusammenstellen und parametrisieren, nicht beliebigen Code über Authoring einschleusen. Der Coding-Agent erweitert Generatoren als getesteten Plattformcode.

| Generator (nur nach Abnahme freischalten) | Geometrie und Gameplay-Metadaten | Einführung |
|---|---|---|
| Primitives/Modular building | Quader, Wände, Öffnungen, Dachflächen, Fenster-Instanzen, Collider und Anker | M2 Proof, M4 |
| Road/track/platform | Splines, Kurven, Steigung, Breite, Brücken, Begrenzung, Checkpoints | M4–M5, Rundkurs M7 |
| Terrain/plot | Höhenfeld/Fläche, Wassergrenzen, Bauzellen, Hindernisse | M4 |
| Interior | Räume, Durchgänge, Treppen, Türen, begehbare Flächen | M4 nach Bedarf |
| Props/vegetation | Wiederverwendbare Bäume, Laternen, Schilder, Deko, skalierte Instanzen | M4–M5 |
| Planet/atmosphere | Kugel, Material, Wolken-/Atmosphärenlayer, Marker | später nach Kartenbedarf |

Beispiel eines Gebäude-Presets (Parametergrenzen und Detaillierung per Schema):

```json
{
  "id": "paris_house_a",
  "generator": {"id": "modular_building", "version": 1},
  "seed": 3185,
  "dimensions_m": [12, 14, 10],
  "facade_material_id": "limestone_ivory",
  "floors": 4,
  "roof": {"type": "mansard", "material_id": "slate_blue", "walkable": true},
  "window_pattern": {"rows": 4, "columns": 5, "lit_fraction": 0.25},
  "gameplay": {"collision_profile": "solid_building", "anchor_pattern": "roof_edges"}
}
```

Compiler-Aufgaben:

- Generator expandiert Seed und validierte Parameter deterministisch; Maße, Vertex-/Instanz-/Objektzahl und verschachtelte Referenzen begrenzen. Kollisionsproxies und logische Anker explizit ausgeben, nicht aus allen sichtbaren Fenstern komplexe Mesh-Collider erzeugen.
- GLB exportieren, gegebenenfalls UV2 (Lightmap-UV ohne Überlappungen) und Asset-Instanzen erhalten; Texturen, Materialrollen, Maßeinheit, Achsen, LODs und Bounds validieren. Statische Geometrie bündeln, aber Chunk-Culling nicht durch ein einziges riesiges Mesh sabotieren. Rigged Assets nicht blind vereinfachen.
- Build-Cache keyed durch kanonisches JSON, sämtliche transitiven Asset-Hashes, Generator-/Compiler-Version, Bake- und Zielprofil. Gleiche Eingaben wiederverwenden. Build-Ausgabe immutable; Assets nach Hash deduplizieren. Deterministische IDs und Gameplay-Geometrie; GPU-Bakes/Encoder können zwischen Geräten variieren, Output-Hashes trotzdem im Manifest speichern.
- Output enthält Bundle-Manifest, GLB/Instanzen, Materialreferenzen, optional Lightmaps/Probe-Daten, Kollisions-/Navigation-/Ankerdaten, Budgetbericht, Versionen und Preview-Refs. Kein generierter Code im Bundle. Der Player lädt nur fertig gebaute freigegebene Pakete.
- Async-Jobs mit CPU/GPU-Zeit-, Speicher-, Dateigrößen- und Kostenlimit, Cancellation, Retry, Logs und Audit. Untrusted Input isoliert verarbeiten, kein Shell-Interpolation/Plugin-Code aus JSON, keine unkontrollierten Netzwerkzugriffe. Bake-Worker außerhalb Shared Hosting (lokal oder dedizierter Host), nicht im Browser und nicht im PHP-Request. Bei Ausfall bleibt altes Release aktiv.

### 7.5 Material- und Beleuchtungssystem: Afterlight-Prinzip sinnvoll nutzen

| Technik | Statisches Action-Level | Veränderliche Basis | Qualitätsstufe |
|---|---|---|---|
| PBR/IBL (HDR-Umgebung, Base Color, Normal, Roughness/Metallic) | ja | ja | alle |
| Baked GI / Lightmaps | optional für feste Geometrie und feste Lichtlage | nur für unveränderliches Gelände/Hintergrund, niemals für frei platzierte Gebäude fest einbacken | ab M4, Tablet-fähig sofern Assetbudget |
| Light Probes / Umgebungslicht | für bewegte Figuren/Fahrzeuge | stabile lokale Ambient-/Probe-Lösung, keine veralteten Schatten | alle geeigneten Profile |
| Dynamische direkte Beleuchtung/Schatten | ausgewählte bewegte Objekte, Sonne | notwendig für Gebäudezustände; reduzierte Shadow-Map/Contact-Shadow auf Tablet | skalierbar |
| AO | baked oder Material-AO; SSAO optional | AO/Contact Shadows; SSAO optional | Medium/High nach Test |
| Reflexionen | Environment Maps, einzelne Planar-Reflection oder SSR optional | Environment Maps, dynamische Reflexion nur gezielt | High nach Test |
| Volumetrik/Wetter | Nebel, einfache Lichtkegel/Partikel; echte Volumetrik optional | gleiche kontrollierte Effekte | skalierbar |
| HDR/Tone Mapping | intern linear/HDR soweit möglich, Ausgabe SDR als Standard | gleich | HDR-Display-Ausgabe optional, nicht erforderlich |

**Statisch:** Offline-Bake (z. B. Blender/Cycles, erst nach PoC) berechnet indirektes Licht für ausgewählte Level-Chunks; GLB trägt eigene UVs, Lightmap-Texturen und Mapping im Questoria-Manifest. glTF-Core garantiert keine portable Lightmap-Semantik; ein expliziter Engine-Adapter bindet UV2, Intensität und Farbraum. Direktes Licht, dynamische Schatten und Specular separat behandeln, damit Licht nicht doppelt addiert wird. Bewegte Figuren erhalten Umgebungslicht/Probes und Echtzeitschatten, nicht die Lightmap des Bodens.

**Dynamisch:** Freie Basisplatzierung und Tag-/Nachtwechsel sind kein statisches Bake-Problem. Nutze dynamische Sonne/IBL, vereinfachte Kontakt-/Blob-Schatten und lokale Lichtquellen; optional mehrere vorberechnete Lichtlagen für unveränderliche Geometrie. Kein Bake bei jedem Gebäude-Upgrade, kein alter Gebäudeschatten auf neuem Grundstück. Statisch gebackene Levels haben ein fixes Lichtprofil oder separat gebaute Varianten. Echte Tageszyklen und zerstörbare Umgebung erst dann, wenn ihr Lichtmodell dazu passt.

PBR-Materialvertrag: albedo/base color in sRGB (ohne eingebrannte Glanzlichter und Schatten), normal/roughness/metallic/AO in linearem Datenfarbraum, erlaubte Sampler/UV-Wiederholung, emissive und optional Texturvarianten. Normalmaps aus geeigneten Höhen-/Materialdaten oder geprüfter Konvertierung; ein KI-Farbbild ist noch kein vollständiges physikalisches Material. Texturen nahtlos und in konsistenter Texeldichte; Makrovariation/Decals gegen Wiederholungsmuster. Verwendbare Materialfamilien z. B. Stein, Glas, Metall, Asphalt, Wasser, Vegetation, Cel-/Toon-Stil. Keine Agenten-GLSL/WGSL-Uploads. Erst vorhandene Engine-PBR-/Postprocess-Module nutzen, eigene Shader nur für nachgewiesene Lücken und mit Fallback.

### 7.6 Asset-Produktionsvertrag und visuelle Content-Schleife

| Rolle | Anfangsformat / erforderliche Metadaten |
|---|---|
| Karten-/Hintergrundlayer | WebP, feste Ausschnitte/Kacheln, Palette, Parallax-Faktor |
| Gebäude/Prop | GLB oder Generator-Preset, Scale, Pivot, Footprint, Collider, Materialprofil, Zustandsvarianten |
| Fahrzeug | GLB, Rad-/Steuerungsachsen, Attachments, Collider, Material- und Audio-Bindings |
| Steuerbare 3D-Figur | GLB mit Rig, erwarteten Clips und Bindings, Collider, Controllerprofil |
| PBR-Material | Base Color/Normal/ORM, optional Emissive, UV-Scale, Farbraum; KTX2-Varianten nach Test |
| Baked Lighting | Lightmap(s), UV2-Mapping, Probe-Daten, Lichtprofil-/Scene-Hash |
| Figur 2D | Sprite-Atlas + Frame-JSON, Animationsslots, FPS, Pivot, ggf. Richtungen |
| UI, Medaille, Item, Bauplan | SVG (sanitized) oder WebP/PNG, Icon-/Detailvariante, Text separat lokalisiert |
| Partikel, Licht, Wasser | Atlas/Texturen, Parameter für freigegebene Effekte; keine frei gelieferten Shader |
| Track | JSON mit Streckenmodulen, Anschlussmarkern, Spawn-/Ziel-/Checkpointpunkten, Ankern |
| Audio | MP3/OGG, Dauer, Lautheitsbudget, Rolle, optional Untertitel/Transkript, räumliche Zonen |

ComfyUI/andere Generatoren liefern Konzeptbilder, Texturen, Icons und Sprite-Quellen. Der Agent startet mit **Style Brief + Referenzansicht**, lässt Geometrie/Material erzeugen, vergleicht tatsächliche gerenderte Screenshots aus mehreren Kamerawinkeln mit dem Zielbild, repariert Maßstab, Wiederholungen, Beleuchtung und sichtbare Kollisionsfehler. Vor Asset-Skalierung zuerst einen vollständigen Beispiel-Prop und einen animierten Charakter abnehmen. Richtungs-/Stil-Konsistenz prüfen, nicht 30 Modelle aus unzusammenhängenden Prompts bauen.

Charaktere bleiben der anspruchsvollste Bereich. Rig, Hautgewichtung, Gelenke, Clip-Transitions, Hände und Fußkontakt prüfen. Generisches kompatibles Humanoid-Rig und kuratierte Animationen (Idle/Run/Jump/Land/Swing/Flight) zuerst; Blender-/Retarget-Worker oder 3D-Generierung als optionale Zulieferer. Fahrzeuge benötigen saubere Radknoten, Lenkwinkel und eine Modellorientierung. Charakter-Bindings, Clip-/Attachment-Prüfung, Pose-Preview und ein 10-Sekunden-Animationstest als Pflicht. Keine Behauptung, ein 2D-Bild könne per Klick garantiert zu einem guten spielbaren Modell werden.

### 7.7 Action-Runtime – echte Mechaniken statt drei austauschbarer Skins

Gemeinsam: Canvas/Engine-Lifecycle, AssetLoader, Kamera, Input-Actions, Track-/Segment-Loader, räumliche Abfrage, Objektpool, Checkpoints, einfache Collider/Trigger, Collectibles, Objectives, Ergebnisdaten, VFX/Audio und Quality Profile. Separate Controller für Laufen/Schwingen, Flug und Auto. Kein universeller Physikbaukasten.

- **Exploration:** begrenzt frei begehbarer Stadtblock oder Innenraum; Third-Person-Kamera, analoges Laufen, Sprung, Schwerkraft/Kollision, Interaktion und Sammelmission. Echte räumliche Bewegungsfreiheit in einem kontrollierten Gebiet; keine Open World. M4 liefert einen ersten kleinen spielbaren Abschnitt, wenn M0-Test tragfähig.
- **Runner/Traversal:** automatisch vorwärts, horizontale Spurwahl oder begrenzt freie Seitenbewegung, Sprung, Ausweichen, Höhenwechsel, Checkpoints, Sammelobjekte. Module definieren Anschlüsse und erreichbare Übergänge. Kein Zwang, sämtliche Level als drei Spuren darzustellen.
- **Swing:** sichtbarer Anker und Seil, kontrollierte Flugkurve oder begrenztes physikalisches Pendelmodell, Impulserhalt beim Loslassen, Zielhilfe, Landung und schnelles Recovery. Mehrere alternative Anker/Routen und zeitliche Entscheidungen statt vollständig automatisierter Zwischensequenz. Erst kinematisch; ein Rope/Constraint-Spike nur bei unzureichendem Spielgefühl.
- **Flight:** kontinuierliche horizontale/vertikale Kontrolle im 3D-Korridor, Ringe, Ausweichen, Boost, Ziele, weiche Grenzen und Kamera. Optionaler Schwebemodus später; keine 6DoF-Flugsimulation nötig. Die erste Fassung fliegt mit Spuren und festen Höhen (M5), die freie Steuerung folgt in M6. Runner und Flug sind ein Eventtyp `runner` ([Entwurf](2026-12-24_runner-framework.md)); die Beispiele mit `traversal_3d` in § 3 und § 4 sind älter.
- **Racing:** seit 25.12.2026 als Miniatur-Rennen in 2,5D mit RC-Autos geplant, nicht als 3D-Szene: gemalte Bildschichten, feste schräge Sicht, Kamera folgt dem Auto, Fahrbahn und Physik als 2D-Daten ([Konzept](2026-12-25_rc-rennspiel-konzept.md)).

Touch und Desktop nutzen dieselben Input-Actions; gerätespezifische Eingabe und UI, nicht separate Spielregeln. Kamera-Kollision und Lesbarkeit bei kleinen Displays, optional Auto-Kamera und Assist. Gamepad optional. Plattform definiert Parameterbereiche und Objectives, Agenten liefern Tracks, Geometrie, Figuren, Hindernisse, Collectibles, visuelle Inszenierung und Rewards. Kein Level darf auf ein bestimmtes Qualitätsprofil angewiesen sein.

### 7.8 Basis und Strategie – räumlich sichtbar, wirtschaftlich substanziell

**Geändert am 24.12.2026:** Sascha hat gemalte, nicht drehbare Gebäudebilder nach dem Vorbild Forge of Empires gewählt. Gebaut wird die Stadt im [Spielausbau](../archive/2026-12/2026-12-24_spielausbau/README.md#stadt) (M3b), der nächste Absatz gilt für die Basis nicht mehr.

Isometrische 3D-Basis als Zielrenderer: Kamera Pan/Zoom/optional 90°-Rotation, Raster (Start 12×12 oder 16×16), Platzierungs-Ghost, gültige Flächen, Footprint, Gebäude-Level-Modelle, Produktion, Wege und Bewohner auf Pfaden. Anklicken öffnet zugängliche Angular-UI. Falls reale Tablet-Grenzen das verhindern, begrenzte 2,5D-Variante mit konsistenten vorgerenderten Sprites als bewusstes Qualitätsprofil bzw. alternativer Scope. Nicht ein komplett anderes Spiel pro Gerät entwickeln. Basis-Zustand bleibt unabhängig vom Renderer.

Civ-/Anno-Feeling entsteht durch echte Entscheidungen: Lager versus Produktion, Kosten/Ertrag, Ausbauflächen, Baupläne, Forschungsfreischaltungen und später 2–3 Produktionsketten mit Engpässen. Keine verpflichtende Wartezeit, alternative Wege über Missionen. M8 liefert einen strategischen Spielkern; ein eigener rundenbasierter Hex-Karten-Krieg mit vollständiger Gegner-KI ist späteres separates Spielmodul, nicht notwendige Grundlage der Basis.

### 7.9 Performance- und UX-Budgets (Startwerte, messbar revidieren)

| Kriterium | Startbudget / Gate |
|---|---|
| Referenzgeräte | Mindestens tatsächliches Zieltablet + Desktop; Modell, OS, Browser, DPR dokumentieren |
| FPS | 60 angestrebt; mindestens stabil 30 auf definiertem Tablet-Profil; p95 Frametime <= 33,3 ms im 3-Minuten-Test ohne initiales Laden; zusätzliche Frame-Spikes >100 ms und Input-Latenz dokumentieren |
| Renderauflösung | begrenzter DPR/Hardware Scaling; adaptive Qualität ohne Steuerungsänderung, Hysterese gegen Flackern |
| Erstes 3D-Missionspaket | Ziel 10–20 MiB komprimierte Medien für ersten Abschnitt inkl. Lightmaps; shared/cached separat messen; kein ungeprüftes 100-MB-Initialpaket |
| Texturen | meist 512/1024 px; 2048 nur mit Begründung; Atlas/KTX2 nach Messung; normal/ORM/Lightmaps ins Gesamtbudget |
| Charakter GLB | Richtwert <=25k sichtbare Dreiecke, wenige Materialien; Rig-/Bone-/Texture-Limits definieren und messen |
| Sichtbare Szene | Start-Richtwert Tablet <=150 Draw Calls und <=300k sichtbare Dreiecke im Referenzabschnitt; messen und profilabhängig anpassen, keine universelle Garantie |
| Licht | Tablet: 1 zentrale Shadow-Light oder vereinfachte Schatten, begrenzte dynamische Lichter, keine teuren Pflicht-SSR/Volumetrik-Pässe |
| Streckenobjekte | Instancing, Pooling, Chunk-/Frustum-Culling, LOD, nächste Abschnitte vorladen; keine Echtzeit-Schatten für jedes Objekt |
| Touch | 48 CSS-px als Designziel, Safe Areas, Pointer Capture, keine unbeabsichtigten Scrollgesten, keine Pflicht zum komplexen Multitouch |
| Szenewechsel | alter Ticker/Renderloop, Listener, GPU-Ressourcen, Audio und Requests beendet; wiederholter Wechsel ohne dauerhaft wachsenden Speicher |
| Stabilität | WebGL-Kontextverlust, Hintergrundtab, Resize, Hoch-/Querformat, Offline/Retry; klarer Fallback statt Hängen |
| Accessibility | Tastatur und Screenreader-fähige Menüs, Canvas-Objekt-/Aktionsalternative, Vorlesemodus, reduzierte Bewegung, alternative Ziele/Assist bei motorischen Pflichtmissionen |

Qualitätsprofile aus derselben Scene/Gameplay-Definition: `tablet` (skalierte Auflösung, einfache Schatten, IBL, baked Lightmaps falls vorhanden, begrenzte Partikel), `standard` (mehr Details, bessere Schatten/AO), `high` (optionale Reflexionen, hochwertige Effekte). Tatsächliche Auflösung/FPS im Debug-Menü zeigen, Quality Switch muss Steuerung, Collider und Fortschritt unverändert lassen. WebGPU/HDR-Ausgabe optional nur nach Feature-/Gerätetest. WebGL2-Fallback sauber initialisieren. Physikalisch richtiges Licht ist kein Vorwand für eine Diashow.

Messwerte sind Akzeptanzziele, keine bereits erzielte Performance. Stage-/Safe-Area-Kontrakt (ADR-017) beibehalten. Ticker nur während sichtbarer aktiver Szene; fixed/bounded delta, Pause bei verstecktem Tab. Keine API-Aufrufe pro Frame. Animationsevents und UI-Zustand aggregiert an Angular übergeben. Erster visueller Prototyp mit finalähnlichen Medien, nicht nur bunten Würfeln. Teste kaltes/warmes Laden, begrenzte Netzverbindung, 10 wiederholte Szenenwechsel, 10 Minuten Spielen auf Tablet (thermische Drosselung), Browser-/GPU-Fehler, Input und Replay. Headless/Software-GPU-Benchmarks finden Regressionen, ersetzen aber kein echtes Gerät. Performance-Limits in MCP Discovery veröffentlichen.

## 8. Qualitäts-Gates für Agentencontent

Maschinenlesbare JSON-Schemata allein reichen nicht. Ein formal korrektes Level kann unspielbar sein. Jede Veröffentlichung erhält einen Report mit `errors`, `warnings`, `checks`, `tested_revision`, `engine_version`, `asset_hashes`, `preview_refs` und reproduzierbaren Ergebnissen.

| Gate | Was wird geprüft? | Konsequenz |
|---|---|---|
| Struktur | Schemas, bekannte Event-/Behavior-Typen, IDs, Versionen, Parameter | Blocker bei Fehlern |
| Referenzen | Welt, Karten, Gebiete, Missionen, Items, Figuren, Assets, Clips, Ziele | Blocker bei fehlenden Referenzen |
| Progression | Erreichbarkeit vom Start, keine Zyklen in harten Abhängigkeiten, genug garantierte Belohnungen für Pflichtausbau | Blocker bei nachweisbaren Sackgassen |
| Ökonomie | Wertebereiche, Überlauf, Produktionsgrenzen, Reward-Caps, First-clear, Upgradekosten und erwartete Mindestpfade | Blocker bei ungültigen Werten; Balancing-Warnung bei fraglicher Kurve |
| Asset-Sicherheit | erlaubte Typen, Pfade, Größe, Decode, Rechte/Provenance, SVG/GLB-Sicherheit | Blocker bei unsicherem oder fehlendem Asset |
| Asset-Qualität | Perspektive, Pivot, Footprint, Clip-/Rig-Bindings, Sichtbarkeit/Transparenz, konsistenter Stil | technische Fehler blockieren, gestalterische Review |
| Level-Geometrie | Segmentanschlüsse, Spawn/Ziel, Collider, Sprungweiten im erlaubten Profil, sichere Checkpoints, erreichbare Sammelobjekte, keine unbegrenzte Generator-Expansion | Blocker für nicht nachweislich erreichbare Pflichtziele |
| Scene Build | transitive Hashes, Generator-/Compiler-Version, GLB/UV/LODs/Collider, Abhängigkeiten, Bounds, gültige statische/dynamische Lichtprofile | Blocker bei veraltetem/fehlendem Build oder unzulässigen Daten |
| Licht & Materialien | fehlende Maps, falsche Farbräume, unpassende UV2, sichtbare Lightmap-Artefakte, Basis-Gebäude mit dynamischen Zuständen | technische Fehler blockieren; visueller Review |
| Game Feel | Input-Reaktion, Kamera, Animation, Ziele, schnell wiederholbare Runs, faire Checkpoints, Assist | menschliche Abnahme für neue Mechanik bzw. anspruchsvolle neue Level |
| GPU-/Netzbudget | definierter Replay, Framezeiten, Draw Calls, Textur-/Bundle-Größe, Ladezeit, Lifecycle | Blocker bei überschrittenem verbindlichem Budget, echte Gerätetests für neue Profile |
| Runtime Smoke | Level laden, Start, Gameplay, Erfolg/Retry, Rückkehr zur Karte, Speichern, Fehlerpfad | Blocker bei Crash/Timeout/fehlerhaftem Abschluss |
| Browser Preview | Screenshots/Vorschau mit Tablet-/Desktop-Viewport, fehlende Texturen, Konsole, Ladebudget | Blocker bei fehlenden Pflichtassets; Review bei visueller Qualität |
| Veröffentlichung | kompatible Engine, unveränderte Revision, Migration, Release-Historie, Authoring-/Publishing-Rechte | Blocker bei Konflikt oder ungeprüfter Änderung |

Für Runner-Strecken zuerst einen deterministischen technischen Replay/Bot mit bekannten Eingabeaktionen und Geometrie-Regeln einsetzen. Playwright erfasst Screenshots aus festen Kamera-Presets, Konsole, Ladefehler, Bewegung und Regressionen; visueller Vergleich mit kuratierten Referenzen, mehreren Blickwinkeln und realem Gameplay, nicht nur einem Screenshot. Compiler-Reports gelten ausschließlich für die getestete Revision und Build-Hash. Ein erfolgreicher Bot-Lauf beweist nicht, dass eine Mission für Menschen gut spielbar und unterhaltsam ist. Neuartige Mechaniken oder anspruchsvolle Level zunächst von einem Menschen testen lassen. Preview mit isoliertem Testprofil, niemals echte Spielstände ändern oder Belohnungen gutschreiben.

## 9. Roadmap: eigenständig spielbare Meilensteine

**Regel:** Ein Meilenstein ist erst abgeschlossen, wenn er auf der echten Zielplattform spielbar ist. Kein Schema für zukünftige Fähigkeiten als angeblich verfügbar publizieren. Jede Phase endet mit lauffähigem Build, Tests, einer vollständigen Referenzmission bzw. einem vollständigen Spielkreislauf, Rückwärtskompatibilität und aktualisiertem Authoring-Toolkit. Engine- und Authoring-Releases in kompatibler Reihenfolge ausrollen.

Nettoaufwände sind breite, nicht gemessene Planungswerte für einen erfahrenen Solo-Entwickler mit Coding-Agenten, wiederverwendeten oder einfachen Testassets. Sie enthalten Implementierung und grundlegende Tests, nicht unbegrenzt hochwertige individuelle Charaktere, Lizenzklärung oder Hochglanz-Content sämtlicher Welten. Nach M0, M2, M4 und M6 neu schätzen. Ein Entwicklungstag ist kein Kalendertag; kein Lieferterminversprechen. Qualität vor Scope.

| Meilenstein | Spielbarer Stand | Richtwert |
|---|---|---:|
| M0 — Cinematic-3D-Spike & Baseline | Alte Welt stabil; steuerbare 3D-Szene mit Spielziel, identischer Renderer-Test, ACL-/Hosting-ADR | 6–12 Tage |
| M1 — MCP Content Authoring & Ownership | Zwei getrennte Creator-Accounts erstellen private Missionen mit vorhandenen Mechaniken, lokal spielbar; Beitragsmodell vorbereitet | 12–24 Tage |
| M2 — Asset Factory, Scene-Compiler-Proof, Community & Contributions | Community-Planet veröffentlichen, fremden Beitrag prüfen, übernehmen und als neues Release spielen; erste generierte GLB-Szene im Preview | 30–55 Tage |
| M3 — [Wirtschaft, Basis, Story](../archive/2026-12/2026-12-20_questoria-2-m3/README.md) und [dynamische Spielmechaniken](../archive/2026-12/2026-12-18_m3-dynamische-spielmechaniken/README.md) | Wiederholbare Missionen → Material → Gebäude → Produktion → neue Story-Gebiete und Missionen | 10–20 Tage für den bisherigen Umfang, Zusatzaufwand offen |
| M3 Probestück — [Dächer der Altstadt](../archive/2026-12/2026-12-22_probestueck/README.md) | Gebaut und gespielt, Urteil vom 24.12.2026: [ausbauen](../archive/2026-12/2026-12-22_oberflaeche-neu/FEEDBACK.md#urteil-über-das-probestück-ausbauen-24122026), mit geradem Weg | abgeschlossen |
| M3a — [Nutzerverwaltung, Spielkonzepte und Leitfäden](../archive/2026-12/2026-12-22_nutzerverwaltung/README.md) | Ein Nutzer ist ein Spieler, Betreiber legt Nutzer an und verwaltet sie, jeder bearbeitet sein eigenes Profil; Spielkonzepte je Nutzer und gemeinsame Designregeln per MCP und im Browser | abgeschlossen 24.12.2026, auf questoria.info |
| M3b — [Spielausbau](../archive/2026-12/2026-12-24_spielausbau/README.md) | Ganze Oberfläche neu, Klettern mit Kräften und wählbaren Fragentoren, gemalte Stadt mit Vierteln, Ruinen, Aufträgen und Ideen, Memory, Lichterfolge, Musik, alles für jede Welt per MCP | abgeschlossen 25.12.2026, auf questoria.info; Abnahme auf echten Geräten offen |
| M3b+ — [Entwicklungssteuerung](../archive/2026-12/2026-12-25_entwicklungssteuerung/README.md) | Drei Rollen, Vorschläge und Aufträge per MCP, Freigaben vom Telefon, Verwaltung im Chat, Auftragszentrale im Browser (§ 5.9) | abgeschlossen 26.12.2026, auf questoria.info; Durchlauf bis zur Abnahme, Folgetag und Auftragszentrale am Telefon offen |
| M3c — [Nachtatelier, Kapitel 1](../archive/2026-12/2026-12-22_nachtatelier-kapitel-1/README.md) | Erste Welt, die den Spielausbau vollständig nutzt: Superheldengeschichte, acht Kletterlevel, Atelier und Stadt | privat veröffentlicht; archiviert 30.12.2026, Abnahme offen |
| Offen aus dem Feedback — [Tor-Läufer, Kartenduell, Malen, Tower Defense](../archive/2026-12/2026-12-22_oberflaeche-neu/FEEDBACK.md) und [Heldensammler](2026-12-24_heldensammler/README.md) | Als Entwicklungsvorschläge in Questoria übertragen; Umsetzung offen | noch nicht geschätzt |
| M3d — [Persönliche Aufgaben per MCP](../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md) | Agent wertet Ergebnisse je Profil aus und hinterlegt eigene Aufgaben samt Medien, Standardaufgaben bleiben für alle | Ausgeliefert 31.12.2026 |
| M3e — [Lernprofile und Anpassung](../archive/2026-12/2026-12-28_lernprofile/README.md) | Lernprofil je Spieler, Schwierigkeit passt sich an (§ 6.5). Aus der [Schwesterwelten-Planung](../archive/2026-12/2026-12-28_schwesterwelten/README.md) wurde die durchgängige Vertonung umgesetzt | Ausgeliefert 31.12.2026 |
| M4 — Living 3D Worlds & Exploration | Animierte Gebiete, erster begehbarer 3D-Abschnitt. Die Basis entsteht als gemalte Stadt schon in M3b | 18–35 Tage |
| M4a — [Gemeinsame Asset-Bibliothek](2026-12-23_asset-bibliothek.md) | Selbst angepasste 3D-Figuren und Gebäude lassen sich in anderen Welten finden und anpassen. Ausgeplant wird, sobald das erste Modell fertig ist | noch nicht geschätzt |
| M5 — [Runner-Framework](2026-12-24_runner-framework.md): Lauf- und Flugspiel in 3D | Hochwertiger Dachparcours und eine Flugstrecke aus demselben Eventtyp, Touch/Desktop, Asset-/JSON-Authoring | 12–25 Tage (der Entwurf schätzt 11–21 für Boden und Flug ohne Ausbau) |
| M5a — Arena-Kampf | Kampf zweier 3D-Figuren in kleiner Arena gegen den Computer, freie Bewegung auch in die Tiefe | noch nicht geschätzt |
| M6 — Schwingen & freier Flug | Superhelden-Schwingmission und Flugmission mit freier Steuerung | 15–30 Tage |
| M7 — [Miniatur-Rennen](2026-12-25_rc-rennspiel-konzept.md) & zweite Referenzwelt | RC-Rennen in 2,5D mit Gegnern, Touch, Tastatur und Controller, dazu eigenständig generierte zweite Welt | neu zu schätzen (12–25 Tage galten für den alten Umfang) |
| M8 — Content Factory & strategische Tiefe | Tägliche Draft-Produktion, Forschung, Produktionsketten, Expansion | 12–25 Tage |

**Summe grob:** 127–251 Netto-Entwicklungstage für den skizzierten Umfang einschließlich Community-Katalog für angemeldete Nutzer und Owner-genehmigter Beiträge; hochwertige individuelle Asset-Produktion, Feinschliff und ein Betrieb in großer öffentlicher Reichweite können erheblich darüber liegen. Das erste wertvolle Produkt entsteht M2–M3, nicht erst M8. Der frühe M0-Spike verhindert, dass die Plattform monatelang ohne überzeugendes Spielgefühl gebaut wird. Nicht alle Spielarten gleichzeitig bauen. Wenn M0/M4 die Tablet-/Asset-Gates nicht erfüllt, Szene/Details/Renderer anpassen, bevor weitere Inhalte produziert werden.

### M0 — Baseline, Architekturentscheidungen und Geräte-Spikes

**Ziel:** Beweise, dass die bestehenden Karten und die neuen Grafiktechniken auf den tatsächlichen Geräten tragfähig sind. Kein Framework-Zwischenprojekt.

**Arbeitspakete**

- [ ] `STATE.md` und die offenen Smoke-Checks der Kartenüberarbeitung prüfen. Bestehende Welt vom Login über Galaxie bis Missionsabschluss und Save/Reload auf Tablet und Desktop spielen. Fehler priorisieren und Baseline protokollieren.
- [ ] Aktuelle Repo-Konventionen, Content-Formate und vorhandene Drive-Welten inventarisieren. Anonymisierte/neutral gestaltete kleine Fixture-Welt unter Testdaten einrichten; echte Welten nicht ungewollt ins Git übernehmen.
- [ ] Neue ADRs für Produktmodell, MCP-Autorenebene, Ownership/ACL/Community/Contributions, zugriffsgeschützte Asset-Auslieferung, Release-Schnitt, Spielstandrevisionen und Renderer schreiben. Zwei Accounts und getrennte Profil-/Autorenrollen als Testmodell definieren; Betriebskosten/Quoten und Migrationspfad aus bestehendem Login prüfen. Ältere ADRs historisch belassen, Konflikte in `AGENTS.md` ausdrücklich auflösen.
- [ ] Erstelle **einen kleinen gemeinsamen Szenen-Fixture** aus JSON/GLB: begrenzter hochwertig gestalteter Stadtblock oder Halle, mindestens zwei begehbare Höhen, wiederverwendbare Gebäude/Props, PBR-Materialien, Wasser/Emissive, bewegtes Objekt, Sammelziel und Finish. Ein generisches rigged Modell, Touch-/Tastatursteuerung, Third-Person-Kamera. Keine Pflicht-Fandom-Assets.
- [ ] Vergleiche Babylon.js und Three.js in zwei schlanken, isolierten Prototypen mit identischem Fixture, Auflösung, Kamera-Replay und visuell vergleichbaren Schatten-/Licht-Effekten. Messe kaltes/warmes Laden, p95 Framezeit, Draw Calls, sichtbare Qualität, Steuerung, Speicher und 10-Minuten-Tablet-Lauf. Kein zweites produktives Framework. Dokumentiere ADR mit Gewinner, Gründen und Fallback. Babylon bleibt Default bei ähnlichem Ergebnis.
- [ ] Beleuchtungs-PoC: eine statische Szene mit vorbereitetem Licht (UV2 + Lightmap/Probe-Test) und eine bewegliche Figur mit dynamischer Beleuchtung; gleiche Szene ohne Bake als Vergleich. Für frei platzierbare Basisobjekte rein dynamisches Profil testen. Kein C++-Renderer; Bake-Tool nur wählen, wenn Export/Import und optischer Nutzen belegt sind.
- [ ] Kleine isometrische Ansicht derselben 3D-Szene mit ca. 30 Objekten, Pan/Zoom und Platzierungs-Ghost prüfen. Nur bei nicht tragfähigem Ergebnis 2,5D/PixiJS als gezielte Alternative messen. Kein Produktionssystem nötig.
- [ ] M0-Gameplay-Gate: ein 30–60-Sekunden-Sammel-/Erkundungsspiel mit Steuerung, Sprung, Erfolg, Retry, Sound/VFX und klarer Kameraführung auf dem Zieltablet spielen. Visueller Soll-/Ist-Vergleich (Konzeptbild, mehrere In-Game-Ansichten). Prototyp bleibt isoliert; als produktive Capability erst nach M4-Abnahme registrieren.
- [ ] Teste MVP-Uploadgrößen, PHP-Schreibrechte/Staging außerhalb Webroot, atomaren Release-Pointer und geschützte Auslieferung im Shared-Hosting-Testsetup. Keine Produktionsdaten überschreiben.
- [ ] Wähle Authoring-Host/Storage und Budget bewusst aus; lokale stdio- und Remote-MCP-Verbindungs-Spikes. Prüfe ChatGPT/Claude-Verfügbarkeit und Übertragungswege für ein Beispielbild.

**Abnahme:** Alte Welt bleibt vollständig spielbar. Gemeinsames Fixture ist mit beiden Renderer-Prototypen tatsächlich steuerbar und abschließbar; Licht-A/B und isometrische Ansicht sind überprüft. Messprotokoll mit Screenshots, Replay, Browser/Gerät, Frametime, Ladezeit, Speicher-/Szenenwechselverhalten. ADR für genau einen produktiven 3D-Renderer, Entscheidung zu Bake-Tool und optionaler 2,5D-Alternative, Hosting-/Upload-Strategie. Keine Freigabe auf Basis eines Desktop-Screenshots allein; kein Messwert erfunden, wenn Zielgerät fehlt.

**MCP-Ausbau:** noch kein produktiver Schreibzugriff; minimaler Connection-/Discovery-Spike.

### M1 — MCP First: vorhandene Spielmechaniken und Mehrnutzer-Ownership

**Ziel:** Ein Agent kann ohne Dateisystemkenntnisse eine vollständige neue Mission bzw. ein neues Gebiet mit bestehenden Eventtypen bauen, lokal starten und spielen lassen. MCP ist ab hier wirklich nützlich.

**Arbeitspakete**

- [ ] Maschinenlesbare Schemas für tatsächlich implementierte Welt-, Karten-, Episode- und Eventtypen aus dem vorhandenen Toolkit erstellen. Runtime-Registry und Schemas gegeneinander testen. Eventtypen inkl. Varianten/Inline-Regeln unverändert abbilden.
- [ ] Authoring Core mit Draft-Workspace, Revisionen, typisierten Upserts, Batch, Referenzprüfung und Diff; Core separat von MCP-Transport testen.
- [ ] Creator-Kontext an bestehende Account-Identität binden; global eindeutige Welt-ID, Owner-ACL, private Drafts/Assets/Jobs und `get_identity` einführen. Lokale Fixtures für zwei Accounts mit gleichen Slugs. Alle Lese-/Schreiboperationen einschließlich Listen, Suche, Hashes, Revisions- und Fehlerausgaben gegen unerlaubten Fremdzugriff testen. Kein späteres Nachrüsten der Ownership an globalen Pfaden.
- [ ] Erste lokale stdio-MCP-Tools gemäß Tabelle implementieren: Discovery, World/Content lesen, Welt anlegen, Gebiet/Mission/Events bearbeiten, vorhandene Assets suchen, Draft validieren. Lokale Daten ausschließlich in Staging bearbeiten.
- [ ] Bestehende Assets per Registry aufnehmen; MVP nutzt vorhandene oder mitgelieferte Fixture-Assets. Noch kein generischer externer Download erforderlich.
- [ ] CLI `validate` / `export` / lokaler Preview-Import auf denselben fachlichen Funktionen. Lokalen `ContentService` mit Fixture-/Draft-Modus nur für Entwickler verbinden; Preview nie in normaler Spielansicht anbieten.
- [ ] Fehlerberichte mit konkreten JSON-Pfaden und Korrekturhinweisen liefern. Revision und ID-Verhalten testen. Doku und LLM-Prompts synchronisieren.

**Spielbarer Slice:** Zwei Creator haben getrennte Welten; je ein Agent kann seine eigene Welt editieren, aber nicht die des anderen. Ein Agent legt in einer Fixture-Welt ein zweites Gebiet mit zwei aufeinanderfolgenden Missionen an (z. B. Dialog → Bildsuche/Pokémon-Fangspiel → Belohnung). Karte zeigt korrekt die Mission, Abschluss schaltet nächste Mission frei, Save/Reload funktioniert. Keine Änderung an Angular-Code für die neue Mission.

**Abnahme:** unbekannter Eventtyp, fehlendes Asset, ungültige Variante, Konflikt zweier Änderungen werden abgewiesen; vollständige Mission besteht Schema- und Referenzprüfungen. In Codex oder Claude Code eine Mission ausschließlich über die MCP-Tools erstellen, exportieren und spielen. Bestehende Welt unverändert. Tests belegen, dass Authoring-Tools keinen Live-Content überschreiben und kein Zugriff auf fremde Drafts, Assets, Jobs, Listen oder Metadaten möglich ist (auch bei geratenen IDs und manipuliertem `owner_id`).

**Nicht enthalten:** automatischer Bildgenerator, Live-Publish, neues Spielsystem, universeller Editor.

### M2 — Remote MCP, Asset-Factory, Scene-Compiler-Proof, Community und Beiträge

**Ziel:** Ein Agent kann Inhalte und Assets vollständig einreichen. Ein geprüfter neuer Abschnitt steht danach ohne Frontend-/Backend-Code-Release zur Verfügung.

**Arbeitspakete**

- [x] Erster Schritt: Übersicht der verbundenen Apps nach Vorlage Garage übernehmen (`Garage/app/index.php`, Routen `/api/oauth/grants` und `DELETE /api/oauth/grants/{slug}` samt Kontoseite). Jeder Account sieht seine per OAuth verbundenen Clients mit Scopes und letztem Zugriff und kann jeden einzeln trennen; Trennen widerruft alle Tokens dieses Clients sofort. Kommt zusammen mit dem Remote-Zugang auf questoria.info, bevor sich ChatGPT oder claude.ai verbinden. — Umgesetzt als Kontoseite mit `GET/DELETE /api/account/apps` statt der Garage-Routen.
- [x] Remote-MCP-Adapter, OAuth/scopes, Auth, Rate-Limits, Audit, Upload-Quarantäne, Asset-Registry mit Hash und Herkunft. Getrennte Rechte für Owner, Agent, Reviewer und Publisher. Jeder berechtigte Nutzer kann eigene Welt veröffentlichen; kein zentraler Routine-Review für jeden privaten Release. — Owner prüft eigene Releases selbst; `release:publish` ist seine Zustimmung.
- [x] Gemeinsame Galaxie mit Community-Katalog, stabilen Planeten-IDs/Positionen, Suche, Filter, Pagination und Sichtbarkeitswechsel; alle angemeldeten Nutzer finden neue Community-Releases. Private Entwürfe/optionale private Freigaben strikt getrennt, kein anonymer Zugriff. Moderationsqueue, Meldungen, Sperre und Takedown für Release/Asset, auditierte Entscheidungen. — Takedown läuft über die Sperre von Welt oder Medium per `decide_report`.
- [x] Contributions: Richtlinie, isolierter Workspace auf veröffentlichtem Basisrelease, sämtliche erlaubten Content-/Asset-Operationen, Diff/Preview, Revision-gebundene Owner-Entscheidung, Rebase/Konflikte, Merge in Owner-Draft, erneute Validierung/Publish und Credits. Minimaler Owner-Review-Screen oder authentifizierter MCP-Review mit bestätigter Entscheidung. Fremde Agenten dürfen weder Merge noch Publish ausführen. — Owner-Review nur per MCP, kein Review-Screen.
- [x] Weltkanon/Story-Bible und Gebiets-/Missionsgraph als Authoring-Vertrag einführen, MCP-Discovery und Beitrag-Diff um Story-Auswirkungen ergänzen. M2 nutzt bestehende Eventtypen, Basisprogression wird M3 produktiv. — Wie geplant.
- [x] Katalog/API/Asset-Gate auf Objektberechtigung umstellen, einschließlich alter Release-URLs, Vorschauen und Cache-/Widerrufsverhalten. Zwei unabhängige Player-Profile spielen dieselbe Welt ohne Save-/Basis-Zugriff untereinander; Owner sieht keine fremden Saves. — Wie geplant.
- [x] Content-Prüfung, Melde-/Sperrprozess für geteilte Welten, Provenance und Rechtehinweise, sichere Asset-Uploads, Account-Quoten und Job-Kostenlimits praktisch testen. — Auftrags- und Speicherquote auf dem Server nicht bis zur Grenze geprüft (Follow-up).
- [x] Sicheren Upload (prepare/finalize), Vorschau, kleine Dateigrenzen und Worker-Jobs implementieren. Einen ComfyUI- oder API-Generator-Adapter und manuelle/CLI-Dateiübertragung realisieren. Optional ChatGPT-Dateiadapter separat testen. Import zunächst nur erlaubte Quellen. — `import_asset` arbeitet synchron ohne Auftrag; ChatGPT-Dateiadapter nicht getestet (Follow-up).
- [x] Asset-Validatoren für WebP/PNG, Audio, sichere SVGs, GLB und erlaubte Modell-/Bildgrößen; vollständige Character-Rig-Prüfung bis M4/M5. Erfolgreich generierte Bilder und GLBs automatisch als Asset-IDs zurückgeben. — Musik nur als Upload, kein Auftrag; SVG-Erkennung erst in der Schlussprobe repariert.
- [x] Minimaler Scene-Compiler-Proof: einen registrierten modularen Gebäudegenerator aus JSON mit Material-Refs, Kollisionsbox und Ankerpunkten, als GLB + Manifest exportieren; `list_scene_generators`, `get_generator_schema`, `compile_scene`, `get_scene_build` über denselben Job-Core. Cache, Revisionsbindung, Budget, isolierte Ausführung und deterministische Geometrie testen. Noch kein generisches Terrain, kein Bake-Muss. M0-Preview darf das erzeugte Asset laden, ohne eine nicht implementierte Mission als live verfügbar zu deklarieren. — Generator läuft im Desktop-Worker mit `@gltf-transform/core`, kein Blender.
- [x] Draft Preview isolieren: Testprofil, geschützter Link, ausgewählte Revision; keine echten Save-/Reward-Effekte. — Vorschau im Browser mit Netzwerkprotokoll nicht belegt (Follow-up).
- [x] Review-/Publish-Pipeline mit Revision-Hash, Manifest, unveränderlichen Release-Dateien, atomarem Pointer, Rollback und Cache-Versionierung. Mindestens laufende Missionen mit alter Revision schützen. — Wie geplant.
- [x] Authoring-Speicher migrieren und `deploy.cmd content` absichern, Backup/Restore praktisch testen. Alte lokale Entwicklung bleibt möglich, kein doppelter produktiver Schreibweg. — Statt `deploy.cmd content` gibt es `deploy.cmd backup` und `restore-probe.ps1`; kein Deploy synchronisiert Welten.
- [x] Remote Chat-Client-Verbindung verifizieren (Claude/ChatGPT gemäß tatsächlich verfügbarem Konto/Host); alternative CLI/API-Nutzung dokumentieren. — ChatGPT, claude.ai und Codex CLI verbunden, Werkzeugproben nur aus Claude Code; Slice aus einem Chat-Client offen (Follow-up).

**Stand 20.12.2026:** auf questoria.info ausgeliefert und per Skript abgenommen ([Plan im Archiv](../archive/2026-12/2026-12-17_questoria-2-m2/README.md)). Der Slice aus einem Chat-Client mit Spiel im Browser ist offen und als Follow-up geführt.

**Spielbarer Slice:** Creator A lässt per MCP eine eigene zusammenhängende Welt mit zwei Gebieten, drei Missionen, Illustrationen, Icons und Audios erstellen und veröffentlicht sie in der gemeinsamen Galaxie. B und C entdecken und spielen unabhängig mit getrennten Saves. B erstellt einen Beitrag mit einer anschließenden Mission und einer Belohnung samt Asset im bereits unterstützten Legacy-Reward-Format (neue Medaillen-/Wirtschaftsverträge folgen M3). A prüft die Vorschau, akzeptiert, merged und veröffentlicht. C kann anschließend die neue Mission spielen, ohne seinen bisherigen Fortschritt zu verlieren. B erstellt zusätzlich eine eigene Welt. Kein neuer Frontend-Build nötig. Agent steuert außerdem einen Gebäudegenerator mit eigenen Material-Assets und lädt das fertige GLB in den isolierten M0-3D-Preview; produktive 3D-Mechaniken folgen M4.

**Abnahme:** unterbrochener Upload, ungültiges Bild/SVG, Pfadtraversal, SSRF, abgelaufenes Token, Veröffentlichung ohne Recht, gleichzeitiger Draft-Konflikt und fehlerhafte Release-Aktivierung bleiben ohne Einfluss auf den Live-Stand. Assets ohne Spielersitzung oder passenden Weltzugriff nicht abrufbar, selbst bei bekannter Release-/Asset-URL. Nicht berechtigter dritter Account sieht weder private Welt noch private Metadaten; alle angemeldeten Accounts sehen den Community-Release, niemals fremde Drafts. Nach Widerruf eines privaten Grants bzw. Sperre/Rückzug eines Community-Releases werden neue unberechtigte Anfragen verweigert. Spielzugriff allein gewährt keine Draft-/Edit-/Asset-Reuse-Rechte; erlaubte Beitragsreferenzen werden separat geprüft. Save-Manipulationen über fremde Profil-IDs und Sharing durch nicht berechtigte Agenten scheitern. Ein Release zurückrollen und wieder aktivieren. Vorhandenes Level während Veröffentlichung zu Ende spielen. End-to-End-Bild aus mindestens einem Agentenweg tatsächlich einreichen und sichtbar machen, keinen Dateipfad erfinden. Generator-Test: gleiche Eingaben liefern gleiche Geometrie/Metadaten und Cache-Hit, ungültige Parameter oder zu große Expansion werden vor GPU/CPU-Überlast abgelehnt; neuer Build referenziert korrekte Draft-Revision.

**Nicht enthalten:** unbeaufsichtigtes Auto-Publish, neue komplexe Game-Mechaniken.

**Zusätzliche Community-Abnahme:** B kann nicht den World-Draft von A, Policy, private Assets oder Save ändern. B kann weder eigenen Beitrag für A genehmigen noch mergen/publishen. A lehnt einen Beitrag ab (Live unverändert), fordert bei einem zweiten Änderungen an und akzeptiert exakt die neue Revision. Nach paralleler Owner-Änderung wird ein Konflikt gemeldet, alte Zustimmung ungültig; kein Lost Update. Lizenzfehler blockiert Merge. Nach akzeptiertem Merge ohne Publish bleibt C auf altem Release. Publish erweitert den Katalog und die Story ohne Save-Verlust; Release nennt B als Contributor. Gesperrte Welt ist auch bei direkter Asset-URL nicht neu abrufbar. Dritter Account kann keine privaten Vorschauen erraten. Alle Tests mit rechtlich unproblematischen Original-Assets.

### M3 — Spielkreislauf: Ressourcen, Belohnungen und persönliche Basis

**Reihenfolge:** Der [M3-Gesamtplan](../archive/2026-12/2026-12-20_questoria-2-m3/README.md) erweitert den bestehenden Revisionsschutz aus M2 um Konfliktbehandlung, stabile Läufe und gemeinsame Vergaben. Darauf baut der [Teilplan für dynamische Spielmechaniken](../archive/2026-12/2026-12-18_m3-dynamische-spielmechaniken/README.md) auf. Er nutzt die Autoren- und Medienwege aus M2. Die bisherige Gesamtschätzung in § 9 enthält den Zusatzaufwand noch nicht.

**Ziel:** Erstmals ist Questoria mehr als eine Story mit Eventliste: Missionen finanzieren den eigenen, dauerhaft gespeicherten Ausbau.

**Arbeitspakete**

- [x] Optionale `worldProgress`-Erweiterung mit Defaults für alte Saves; `SavegameService` serialisieren und Serverrevisionen/CAS einführen. Alte Client-Kompatibilität/Upgrade-Strategie testen. Größenbudget festlegen.
- [x] `MissionResult`, First-clear/Repeat-Rewards, Medaillen, Sammelobjekte, Baupläne, Ressourcen und konsistente Transaktionen. Alte Lernsterne und `reward`-Events als Legacy-Capabilities beibehalten; keine Doppelvergütung. Story-Fortschritt und Basislevel als getrennte, kombinierbare Voraussetzungen modellieren.
- [x] Dynamische Missionen über MCP aus wiederverwendbaren Datenpools, typisierten Ergebnissen, Auswahl, Kombination, vorhandenen Interaktionen, Enthüllung und wiederaufnehmbaren Runden erstellen. Nach der Pflichtabnahme dynamische Vergaben und transparente Bildebenen ergänzen.
- [x] Basis-Route über Weltkarte/HUD, einfache aber spielbare Rasteransicht mit dem in M0 gewählten 3D-Renderer oder einer kleinen Übergangsansicht, wenn M4 den endgültigen Scene Host liefert. Zustand/Regeln nicht an Grafik koppeln. Gebäude platzieren, upgraden, bewegen; Ressourcen/Kosten anzeigen.
- [x] Produktionsregel mit `settle(now)`, Kapazität, Offline-Ertrag und definierter Zeitbasis. Basislevel über Hauptquartier, Gebiet-/Mission-Freischaltung.
- [x] MCP-Registry für `resource`, `item`, `medal`, `reward`, `blueprint`, `building`, `base`, `progression` und passende Asset-Rollen; Beispiele und Validation.
- [x] Bau-/Reward-/Missionsfeedback (Sound, sichtbare Ressourcengutschrift, Baufortschritt), Touch-Menü und optionaler Vorlesemodus.
- [x] World-Bible/Story-Graph aus M2 mit verbindlichen Story- und Basis-Freischaltbedingungen verbinden, Validator für erreichbare Ressourcen/Baupläne, Voraussetzungen und deterministische Progression ausbauen. Neue Community-Releases ab M3 mit Basisvertrag; vorhandene Releases nicht rückwirkend sperren, Migration anbieten.

**Spielbarer Slice:** Drei Ressourcen, fünf Gebäudetypen, zwei HQ-Level, ein Produktionsgebäude, zwei Gebiete mit zusammen mindestens vier Missionen. Mission 1 liefert Material und Bauplan; Gebäude wird gebaut; Produktion beginnt; Ausbau öffnet Gebiet 2. Alte Missionen bleiben erneut spielbar, eine Medaille und ein Gegenstand werden gesammelt.

**Abnahme:** Offline-/Reload-Ertrag nachvollziehbar, kein negativer Bestand, keine Doppelbelohnung nach Reload/Retry/Timeout, keine Datenverluste beim Save-Konflikt, alte Welt ohne Basis funktioniert. Agent tauscht per MCP Gebäude/Reward-/Medaillen-Assets aus und erzeugt eine zweite, vollständig spielbare Basis-Konfiguration ohne neuen Code. Auf Tablet mit Finger bedienbar.

**Nicht enthalten:** komplexe NPC-KI, Handelsnetze, RTS, Echtzeitkampf oder umfangreiche Civ-Mechaniken.

**Story-/Progressions-Abnahme M3:** Referenzwelt mit mindestens zwei Gebieten, vier aufeinander bezogenen Missionen, einem persistenten Story-Fortschritt, zwei Ausbaustufen und einer Produktionsquelle. Erst Mission abschließen → Material/Bauplan erhalten → Basis ausbauen → nächstes Gebiet und neue Mission freischalten. Award/Medaille inklusive Asset sichtbar. Zweiter Spieler startet mit eigener Basis. Contributor ergänzt Anschlussmission mit erreichbaren Voraussetzungen; unerreichbare Belohnungs-/Bauplan-Kreisläufe werden blockiert. Neue Community-Welten erfüllen den Basis-/Story-Vertrag; Legacy-Welten bleiben spielbar. Kein erzwungener Lern- oder Altersstufenfilter.

**Zusätzliche Abnahme M3:** Fantasienamen lesen, Rechenschatz und Farbenlabor sind allein durch Content spielbar. Ein laufender Versuch übersteht Neuladen ohne erneute Auswahl oder Doppelvergütung. Die drei Beispiele ergänzen die Story- und Basisabnahme. Andere Welten brauchen keine Lernaufgaben.

**Stand 24.12.2026:** ausgeliefert und auf questoria.info abgenommen ([Plan](../archive/2026-12/2026-12-20_questoria-2-m3/README.md#summary), [Belege](../operations/m3.md)). Die Basis ist eine 2D-Rasteransicht. Tablet, Ton, Vorlesen und zwei echte Geräte sind ungeprüft, das Belohnungsbild wird noch nicht angezeigt.

### M4 — Living 3D Worlds, Scene Compiler und Exploration

**Ziel:** Sichtbarer Qualitätssprung: eine echte räumliche Basis, animierte Umgebung und eine kleine frei steuerbare 3D-Mission. Der Compiler wird für die ersten produktiven Szenen einsatzfähig.

**Arbeitspakete**

- [ ] Den in M0 gewählten 3D-Renderer lazy laden; Scene Host, Kamera, Asset-Lader, Instancing/Culling, Lifecycle, Qualitätsprofile, Shader-/Materialregistry, Audio/Partikel. Gemeinsamer Scene-Manifest-Vertrag mit ContentService und Release-ID. Keine generische zweite Engine.
- [ ] Scene Compiler aus M2 um modulare Straßen/Plattformen, Fassaden-/Dachvarianten, Gelände/Plots, Props, PBR-Material-Assets, Kollisionsproxies, Anker, Chunk-/LOD-Budgets, Asset-Optimierung und Preview ausbauen. Registrierung nur für tatsächlich geprüfte Generatoren.
- [ ] Lighting-Pipeline: eine statische Premium-Szene mit M0-validiertem Bake (Lightmaps/UV2/Probe-Mapping, wenn tragfähig), eine dynamische Basis mit IBL/Sonne und korrekten Gebäudeschatten. Vorher-/Nachher-Ansichten, keine dynamischen Gebäude in statische Lightmaps einbacken. Bei untragbarem Bake zunächst hochwertiges PBR/IBL plus Schatten und baked AO, Aufwand begründen; kein selbst geschriebener Pathtracer als Blocker.
- [x] Entfällt hier, seit 24.12.2026 als gemalte Stadt im [Spielausbau](../archive/2026-12/2026-12-24_spielausbau/README.md): Isometrische Basis mit Platzierungs-Ghost, Touch-Auswahl, Baustufen, sammelbaren Produktionseffekten, Bewohnern/Verkehr auf Pfaden, Wasser, Vegetation und Sound. Mindestens fünf konsistente Gebäudemodelle/Varianten. Bei M0-No-go 2,5D-Profil ausarbeiten, kein separater Spielzustand.
- [ ] Gebiets-/Ortskarte inkrementell um interaktive Landmarken, Pfade, Zustandsvarianten und animierte Freischaltungen ergänzen; Galaxie visuell verfeinern und Pan/Zoom/Nebel behalten. Räumliche Karte nur nach bewiesenem Nutzen.
- [ ] Kleine `exploration_3d`-Mission: frei steuerbare Figur in begrenztem Stadtblock/Halle, Kamera, Sprung, Collider, Sammelziel, Interaktion, Checkpoint, Finish/Retry. M0-Prototyp härten, Game Feel und Audio gestalten, an M3-Rewards anschließen.
- [ ] MCP-Registry für 3D-Szenen, Generatoren, Materialien, Lighting- und Kamera-Presets, Figuren/Clips, Behaviors und Interaktionen. Compile-/Preview-/Benchmark-Reports, Asset-Guidelines, Schema und Regressionen synchronisieren.

**Spielbarer Slice:** Eine lebendige Basis, ein dynamisch reagierendes Gebiet und eine 60–120 Sekunden lange Erkundungsmission im gleichen visuellen Stil. Der Spieler erkundet eine kleine räumliche Umgebung, sammelt Material, kehrt zurück und baut ein Gebäude. Agent erstellt eine zweite Szenenvariante mit neuen Gebäudepresets/Materialien und demselben Controller – ausschließlich MCP/Assets/JSON.

**Abnahme:** Menschlicher Gameplay- und visueller Review aus mehreren Blickwinkeln, Tablet-/Desktop-Steuerung und Framebudget, gültige Collider, sichere Spawn-/Zielpunkte, keine veralteten Bakes bei Basisumbau. Test von 10 Szenenwechseln, Grafikprofilwechsel, Ladezeit und Save/Reward. Visuelle Referenzaufnahmen von Basis und Exploration mit tatsächlichem Release-Bundle. Wenn ein Gebiet nur wie ein Hintergrundbild mit Hotspots wirkt, ist der Meilenstein nicht visuell abgenommen.

**Nicht enthalten:** Rewrite aller alten Karten, voll simulierte Bewohner, freie Großstadt, vollständiger Tag-/Nachtzyklus für statisch gebackene Level.

### M5 — Action Foundation: echter 3D-Runner

**Ziel:** Eine vollständig spielbare, attraktive 3D-Action-Mission aus Assets und JSON. Kein 3D-Technikdemo ohne Spielziel.

**Vorlage:** [Runner-Framework](2026-12-24_runner-framework.md). Ein Eventtyp `runner` mit zwei Bewegungsprofilen: zuerst am Boden (Spuren, Sprung, Rutschen), dann im Flug (Spuren, feste Höhen, Fernkampf). Wo die Arbeitspakete unten abweichen, gilt die Einordnung dort.

**Arbeitspakete**

- [ ] M4-3D-Scene-Host und Compiler wiederverwenden, Lazy-Import des neuen Event-/Controller-Moduls. Asset-Bundles/Qualitätsprofile, Kameraführung, Checkpoints und GPU-Freigabe an kontinuierlich geladene Tracks anpassen; keine zweite Runtime.
- [ ] Track-/Segment-Contract, prozedurale Geometrie (Straße/Dach/Quader), Assets für Fassaden/Himmel/Hindernisse, Collider/Trigger, Spawn/Finish/Checkpoint, Objektpool.
- [ ] Runner-Controller mit Laufen, Spur-/Seitenwechsel, Sprungpuffer/Coyote Time, Ausweichen, Kollision, Retry und optionalem Assist. Touch-/Tastatur-Input-Actions, Kamera und klarer HUD. Auf Handy und Tablet wird gewischt: hoch springen, runter rutschen, links und rechts die Spur wechseln; im Flug steigen und sinken hoch und runter eine Höhenstufe ([Entwurf](2026-12-24_runner-framework.md), § 3.2). Reaktionszeit, FOV/Bewegungsfeedback, kontrollierte Effekte und Audio iterativ im realen Spiel abstimmen.
- [ ] Charakter-Preset mit einem rechtmäßig nutzbaren rigged GLB, Animation-Slot-Bindings, Sammelobjekte, VFX/Audio und Zielprüfung. Fallback nur zur Entwicklung.
- [ ] Event-Ergebnis und Belohnungen an M3-Vertrag anschließen; der Lauf bleibt innerhalb EpisodeRun und ist wiederholbar. Keine zusätzliche Szenen-Navigation ins Backend verlagern.
- [ ] MCP-Capabilities für `runner`, Track, Segmente, Props, Charakter, Animations-/Collider-Bindings, Objectives und Schwierigkeit. GLB/Clip-/Geometrie-Validatoren, Preview/Replay-Test.
- [ ] Flugprofil auf demselben Kern: drei Spuren, drei Höhen, Fernkampf, Gegner. Eine zweite Strecke entsteht ohne neue Kern-Datei.

**Spielbarer Slice:** 60–90 Sekunden langer, optisch ausformulierter 3D-Dachparcours mit mindestens drei unterschiedlichen Streckenabschnitten, Hindernissen, Höhenwechseln, alternativen Wegen, Sammelobjekten und Ziel. Vollständiges Lighting-/Materialprofil, bewegte Umgebung, animierte Figur und Sound. Kein grauer Würfelparcours als Endabnahme. Belohnung finanziert ein Basisgebäude. Ein Agent erstellt danach eine neue Streckenvariante ausschließlich aus vorhandenen Bausteinen und eigenen Texturen.

**Abnahme:** realer Tablet-/Desktop-Lauf erfüllt Frame-Budget, Touch fühlt sich zuverlässig an, kein Durchfallen durch kritische Collider, jeder Pflichtsprung nachweislich erreichbar. Pause/Retry/Abbruch/Finish, 10 Wiederholungen ohne Doppelbelohnungen. Validierung erkennt fehlende Clips oder nicht verbundene Segmente. Neue Track-ID ohne Frontend-Build spielbar. Falls 3D auf Zielgerät nicht tragfähig: Scope/Qualitätsprofil anpassen, nicht Hardwareproblem mit zusätzlicher Komplexität überdecken.

### M5a — Arena-Kampf in 3D

**Ziel:** Ein Ninja-Storm-artiger Kampf in einer kleinen Arena: zwei 3D-Figuren bewegen sich frei, auch in die Tiefe, und kämpfen gegeneinander. Der Gegner ist der Computer. Der Meilenstein folgt auf M5, weil Figurensteuerung, Animationsslots und 3D-Host von dort wiederverwendet werden.

**Arbeitspakete**

- [ ] Wegwerf-Prototyp zuerst: Arena, zwei Platzhalterfiguren, freie Bewegung, Ausweichen, eine Kombo, einfacher Gegner. Weitergebaut wird nur, wenn sich der Kampf im Prototyp gut anfühlt.
- [ ] Neuer Eventtyp mit Angular-Komponente auf dem vorhandenen 3D-Host, Lazy-Import, keine neuen REST-Endpunkte. Das Ergebnis geht an den Belohnungsvertrag aus M3.
- [ ] Kampfsteuerung für Touch und Tastatur: eine Angriffstaste für Kombos, Ausweichen, Sprung, automatisches Anvisieren mit mitgeführter Kamera. Block und Spezialangriffe werden nach dem Prototyp entschieden.
- [ ] Gemeinsames Skelett und gemeinsame Animationsslots für alle Kämpfer. Offen ist die Quelle für animierte, rechtmäßig nutzbare Figuren; der Worker erzeugt sie nicht.
- [ ] MCP-Capability und Eintrag in der Eventtyp-Tabelle erst, wenn die Komponente existiert.

**Spielbarer Slice:** Eine Arena, zwei Figuren, ein vollständiger Kampf gegen den Computer mit Sieg, Niederlage, Wiederholung und Belohnung.

**Abnahme:** Auf Tablet und Desktop im Frame-Budget (mindestens stabile 30 FPS), Touch-Steuerung zuverlässig, eine weitere Figur mit demselben Skelett ohne Codeänderung spielbar.

**Nicht enthalten:** Online-Mehrspieler, umfangreiche Move-Listen je Figur.

### M6 — Superhelden: Schwingen und Fliegen

**Ziel:** Ladybug-/Spider-Man-artige Schwingsequenzen und Iron-Man-artige Flugmissionen aus derselben bewährten 3D-Infrastruktur.

**Arbeitspakete**

- [ ] Swing-Controller mit registrierten Ankern, kontrollierten Kurven/Impuls, sichtbarem Seil/Yo-Yo, Release-/Timingfenster, Landung, großzügigem Assist. Mehrere alternative Anker und bewusst gesteuerte Loslass-/Richtungsentscheidungen. Wenn kinematische Lösung nicht trägt, begrenzten Pendel-/Constraint-Spike messen. Keine physikalisch perfekte Seilwelt.
- [ ] Szenen-/Track-Module für Schluchten zwischen Gebäuden, Dächer, Ankerpunkte, alternative Wege und Höhenwechsel. Missionsziel/Checkpoint prüfen.
- [ ] Freier Flug als weiteres Bewegungsprofil des Events `runner` aus M5: stufenlose horizontale/vertikale Lenkung, Boost, Ringe, Hindernisse, Korridorgrenzen und visuelle Effekte. Klare Tablet-Eingabe ohne Zwang zu komplizierten Gesten.
- [ ] Charakter-/Fahrzeug-Slots und VFX-Profile ausbauen: `swing`, `flight`, `boost`, `land` sowie Attachments. Animationen und Geometrie technisch prüfen.
- [ ] MCP-Registry um diese tatsächlichen Fähigkeiten, Assets, Objective-Typen, Parameter und Limits ergänzen. Jeweils eine neue Mission per Agent erzeugen und testen.

**Spielbarer Slice:** Eine 60–120-Sekunden-Schwingmission durch eine stilisierte Stadt und eine Flugmission durch einen 3D-Korridor mit Ring-/Sammelzielen. Beide liefern sinnvolle unterschiedliche Ressourcen und eine Medaille. Die Schwingsteuerung muss sich erkennbar anders anfühlen als Springen, der Flug anders als Spurwechsel.

**Abnahme:** Charakterwechsel per kompatiblem GLB/Preset ohne Controlleränderung. Bei Fehlversuch schneller Checkpoint/Retry, Hilfen funktionieren, Pflichtziel ohne perfektes Timing erreichbar. Replays, FPS, Screenshots und Asset-/Schema-Validierung je Profil. Begrenzte frei steuerbare Teilbereiche aus M4 möglich; noch keine freie 3D-Großstadt.

### M7 — Miniatur-Rennen und Wiederverwendbarkeitstest

**Ziel:** Ein RC-Rennen auf einem scrollenden Diorama und eine zweite eigenständige Themenwelt. Beweis, dass Questoria Plattform statt einer fest verdrahteten Referenzwelt ist. Gestaltung, Zahlenwerte und Abnahme stehen im [Rennspiel-Konzept](2026-12-25_rc-rennspiel-konzept.md); ersetzt den früheren 3D-Zuschnitt.

**Arbeitspakete**

- [ ] Erst Fahrgefühl: Greybox mit einer Strecke, 2D-Physik mit festem Takt, ein Eingabemodell für Touch, Tastatur und Controller.
- [ ] Diorama: Bildschichten, folgende Kamera, Höhe mit Sprung und Brücke, ein Hindernis, vier Fahrzeugtypen.
- [ ] Rennen: drei Gegner mit regelbasierter Fahr-KI, gerichtete Checkpoints und Runden, Zeitfahren und Schnellrennen, Boost.
- [ ] Rennen als Eventtyp mit Missionsziel und Belohnung; MCP-Schemas für Strecke, Fahrzeug und Regeln samt Streckenprüfung. Cup, weitere Strecken, Werkstatt und Items danach.
- [ ] Zweite Welt ausschließlich über Authoring-MCP einrichten: eigenes Cover, Gebiet, Basis, Ressourcen, Gebäude, Belohnungen, Charaktere/Fahrzeuge, Tracks und Missionen. Alle allgemeinen Systeme bleiben unverändert.

**Spielbarer Slice:** Eine zweite Welt (z. B. Radiator-Springs-inspiriert oder neutrale Rennstadt) mit Basis/Garage, zwei Gebieten und mindestens drei Rennmissionen. Ein kompletter Fortschrittszyklus verbessert Garage und schaltet schwierigeren Rundkurs frei.

**Abnahme:** Neue Welt über MCP installierbar, auswählbar und deaktivier-/rollbackbar ohne Änderung des Engine-Codes (außer tatsächlich neuem Racing-Modul und generischen Fehlerkorrekturen). Zwei getrennte Save-Zustände. Mit Lenken/Überholen/Zeiten fühlt sich Rennen tatsächlich wie Rennen an. Tablet-/Desktop-Framebudget, Retry, Release-Update und Aufrechterhaltung alter Welten nachweisen.

### M8 — Content Factory, tägliche Läufe und strategische Tiefe

**Ziel:** Plattformbetrieb mit kontinuierlichem, sicherem Content-Nachschub und mehr Substanz im Basisaufbau.

**Arbeitspakete**

- [ ] Planbarer Agent-Runner, Budget, Job-/Idempotency-Keys, Backlog, Retry, Status und Audit. Eine täglich erstellte additive Mission als Draft, kein ungeprüfter Massencontent.
- [ ] Owner-gesteuerte Tagesrecipes, Quoten, getrennte Tokens und Review-/Freigabeablauf pro Welt bedienen; optional explizit eng begrenztes Auto-Publish nach nachgewiesenen erfolgreichen Läufen. Keine automatische Änderung von Sichtbarkeit, Beitragsrichtlinien oder Sharing-Grants; fremde Beiträge benötigen immer Owner-Zustimmung. Kill switch, Fehlerberichte, Aufbewahrung, Restore, Quoten.
- [ ] Agenten-Recipe für kohärente Missionen: zuletzt publizierten Fortschritt lesen, einen kleinen Anschluss schreiben, Assets wiederverwenden, Schwierigkeits- und Reward-Profile nutzen, Vollständigkeit prüfen. Keine täglichen künstlichen Rückkehrzwänge.
- [ ] Basis vertiefen: Baupläne/Technologien, 2–3 Produktionsketten mit echten Engpässen, Lager, Ausbauflächen, begrenzte Gebietsexpansion, optionale Handels-/Ressourcenentscheidungen und sichtbare Auswirkungen im 3D-Bauzustand. Ein kleines strategisches Szenario mit mindestens zwei sinnvollen Ausbaupfaden, kein Cookie-Clicker mit anderer Textur. Einheiten, vollständige Hex-Expansion, rundenbasierter Kampf und Gegner-KI erst in späteren optionalen Meilensteinen, wenn Basis bereits trägt.
- [ ] Zweite Autoren-Recipe für eine völlig neue Welt mit bekannten Spieltypen. MCP-Discovery, Visual Preview, Asset-Wiederverwendung, Schema-/Release-Kompatibilität gegen mehrere Inhalte härten.
- [ ] Optimierung und Design-Polish anhand echter Gerätetests und Spielbeobachtung. Unbenutzte Behaviors/Mechaniken nicht vorsorglich bauen.

**Spielbarer Slice:** Mindestens zwei Themenwelten mit unterschiedlichen Basen und Action-Spieltypen, eine neue Mission aus dem täglichen Authoring-Flow, eine sichtbare Produktionskette (z. B. Holz → Bretter → Bau), mehrere sinnvolle Technologien und neue Ausbauflächen.

**Abnahme:** Mehrere kontrollierte Tagesläufe; gleiche Run-ID erzeugt keine Duplikate, Worker-Ausfall und Budgetüberschreitung veröffentlichen nichts, fehlerhafter Draft bleibt isoliert. Ein manuell freigegebener Release funktioniert vollständig. Nach neuen Missionen bleiben vorhandene Saves, Medaillen, Baupläne und laufende Runs intakt. Auto-Publish nur nach separater Betreiberfreigabe und getestetem Scope; keine Voraussetzung für Meilensteinabnahme.

## 10. Gemeinsame Definition of Done

Bei jedem Meilenstein:

- [ ] Neue Funktion ist in einer vollständigen, spielbaren Fixture/Referenzmission erreichbar, nicht nur als Unit-Test.
- [ ] Bestehende Welten, alte Saves und alte Eventtypen wurden in Regression-Smokes geprüft.
- [ ] `npm run build`, `npm run lint`, passende PHP-Checks und neu eingeführte Unit-/Integration-/Browser-Tests laufen erfolgreich. Konkrete Testkommandos aus Repo ermitteln; falls keine Testinfrastruktur existiert, klein und zielgerichtet ergänzen, nicht behaupten, es gebe sie schon.
- [ ] Alle neuen Content-Felder, Asset-Rollen, Tool-Schemas, Guards, Beispielwelten und `_authoring/`-Prompts sind im selben Change aktualisiert. Negative Tests für unbekannte Werte.
- [ ] Neue Engine-Fähigkeiten erst nach Implementierung, Abnahme und Rollout als `available` in MCP bereitstellen. Alte Schema-/Engine-Versionen kompatibel halten.
- [ ] Tablet- und Desktop-Smoke dokumentiert (tatsächliche Geräte, Eingabe, Bildrate, Ladezeit, Darstellung, Szenenwechsel). Fehlende reale Geräteabnahme bleibt offen, nicht grün markieren.
- [ ] Für neue 3D-Capabilities: Scene-Compiler-/Manifest-Tests, Geometrie-/Kollisions-/Materialtests, Preview mit mehreren Perspektiven, repräsentativer Gameplay-Replay und reale Performance-Tests. Mindestens eine vom Menschen gespielte, optisch ausformulierte Referenzmission. Keine Abnahme von Mechaniken anhand eines Standbildes.
- [ ] Jede neue Grafikfunktion hat ein kompatibles Tablet-Profil; keine Gameplay-/Progressionsunterschiede durch Grafikqualität. Unvollständige Rig-/Clip-/Bake-/Materialdaten blockieren den betroffenen Release. Bereits veröffentlichte Capabilities bleiben funktionsfähig.
- [ ] Agent hat mindestens eine neue Content-Variante ausschließlich über vorhandene Tools/JSON erstellt; kein welt-/figurspezifischer Branch im Plattformcode.
- [ ] Security- und Save-/Release-Regressionen für die jeweils geänderten Grenzen bestanden; negative Cross-Account-Tests für neue Tool-, API-, Asset-, Job-, Preview- und Cache-Wege. Community-World-Test mit getrennten Saves, isolierten Beiträgen, Owner-Review, Konflikten, Rückzug und Moderationssperre; keine automatische Übernahme fremder Beiträge durch Agenten. Rechte/Provenance dokumentiert.
- [ ] Deploy- und Rollback-Pfad erprobt, `STATE.md`, Code Map, ADR-Index und Phase-Report mit tatsächlich verifizierten Ergebnissen aktualisiert. Bestehende Daten nie ungesichert migrieren.

## 11. Optionaler Ausbau — erst nach den Kernschleifen

- Öffentliche Selbstregistrierung bzw. anonymer Zugriff, erweiterte Community-Discovery (Empfehlungen, Collections, Bewertungen) und freiwilliges Remixing mit Lizenz und neuer Welt-ID. Der Community-Katalog für angemeldete Nutzer, Meldungen und Owner-genehmigte Beiträge sind bereits M2-Pflicht; Marketplace bleibt optional.
- Mehr Bewegungsfreiheit: größere zusammenhängende Third-Person-Gebiete, erweiterte Schwingphysik, komplexere 3D-Exploration. Kleine freie Erkundungsabschnitte sind bereits M4-Ziel. Nur skalieren, wenn Controller, Grafikpipeline und Zielgeräte bewiesen sind.
- Weitergehende Grafik: GPU-Light-Probe-Updates, mehrere Lichtlagen, ausgewählte dynamische Reflexionen, hochwertigeres Wasser, WebGPU/HDR oder eigener spezieller Bake-Algorithmus erst mit gemessenem Nutzen. Keine Pflicht zur Nachbildung des Afterlight-C++-Renderers.
- Rundenbasiertes Strategie-Subsystem mit Hex-Feldern, Einheiten, Forschung, Expansion und einfacher KI. Nicht mit dem persistenten Basisspiel verwechseln. Komplexe Diplomatie und Multiplayer sind eigenständige Projekte.
- Weitere Kampfarten (Arena-Kampf: M5a), Angeln, Kochen, Rätsel, Tower Defense als registrierte Spieltypen. Ein neuer Mechanismus erschließt neue Content-Varianten; keine Franchise-spezifischen Hardcodes.
- Offline-first mit IndexedDB und versioniertem Content-Cache, falls Bedarf. Auth-/private-Asset-Caches bei Logout/Profilwechsel gemäß Sicherheitskonzept behandeln.
- Visueller Editor optional für Menschen, wenn Agenten und JSON nicht genügen. MCP ist bereits der primäre Autorenweg; kein Editor als Vorbedingung der Plattform.

## 12. Übergabe an Codex / Claude Code

### 12.1 Empfohlener Auftrag zur ersten Session

> Lies AGENTS.md, STATE.md, docs/PROJECT.md, docs/code-map.md, alle einschlägigen ADRs und diesen Masterplan. Prüfe tatsächlichen Repo-/Content-Stand und die offenen Smoke-Checks. Erstelle unter docs/planning/ einen Detailplan ausschließlich für M0, inklusive Akzeptanzkriterien, betroffener Dateien und Testplan. Implementiere keine M1+-Features und führe keinen produktiven Deploy durch. Kläre den Hosting-/Authoring-Spike durch messbare Tests. Definiere die Mandantentrennung, Ownership, Community-Publishing, isolierte Beiträge mit Owner-Review und geschützte Asset-Auslieferung als ADR vor dem ersten Authoring-Code; Plane zwei getrennte Creator-Accounts und getrennte Spielerprofile als verpflichtende Abnahmefixtures. Baue einen gemeinsamen 3D-Szenen-Fixture mit einem echten 30–60-Sekunden-Spielziel, messe ihn mit Babylon.js und Three.js bei vergleichbarer Qualität und auf den realen Geräten. Prüfe statischen Lightmap-Bake versus dynamisches Basis-Licht. Schreibe ADR-Vorschläge (genau ein produktiver Renderer) und dokumentiere Blocker. Wähle keine Engine aufgrund von Demo-Screenshots allein. Behalte existierende Content-Dateien und Spielstände kompatibel. Stoppe nach dem M0-Report und der Geräteabnahme; markiere nicht geprüfte Punkte ausdrücklich als offen.

Für jeden folgenden Meilenstein denselben Auftrag mit konkreter Phase wiederholen. Keine Anweisung "implementiere Questoria 2.0 komplett". Bestehende Coding- und Commit-Conventions befolgen. Scope nur bei begründetem ADR ändern, nicht aus Bequemlichkeit. Content-Agent und Coding-Agent haben unterschiedliche Rollen; nur Coding-Agent darf Engine und Tool-Registry erweitern.

### 12.2 Späterer Prompt für den täglichen Content-Agenten

> Du bist Questoria-Content-Autor, kein Engine-Entwickler. Lies die verfügbaren Capabilities, Zielwelt, existierenden Gebiete/Missionen, Progressions- und Asset-Regeln über MCP. Prüfe get_identity, die eigene Weltberechtigung und das Account-/Weltbudget. Wähle genau einen offenen, vom Owner explizit erlaubten Content-Auftrag innerhalb der Betreiberpolicy. Erstelle einen Draft auf dem aktuellen Release und ergänze eine kurze, abwechslungsreiche Mission mit erlaubten Spielmechaniken. Liefere vollständige Belohnungsdefinitionen einschließlich Icons/Medaille/Sammelobjekten, benötigte Aufgaben, Levelobjekte, Charakter-/Fahrzeug-Presets und Assets; verwende vorhandene Assets, wenn passend. Erzeuge fehlende Medien über den Asset-Worker oder reiche eigene Dateien mit dokumentierter Herkunft ein. Für 3D nutze registrierte Generatoren, Material- und Lichtprofile, liefere Scene-/Track-JSON und starte den Scene Compiler. Prüfe Build-Manifest, mehrere Vorschauansichten, Gameplay-Replay und Budgets. Keine selbst gelieferten Shader, Skripte oder nicht registrierten Generatoren. Verändere keine bestehenden Spielerstände, freigegebenen IDs, Wirtschaftsregeln oder Engine-Dateien. Halte Asset-/Kostenbudget ein. Validiere den Draft, repariere Fehler, lasse den Preview-/Replay-Test laufen, reiche Diff und Report zur Freigabe ein. Veröffentliche nur, wenn der konkrete Job eine explizite, dafür gültige Owner-Publishing-Policy besitzt. Für Beiträge zu fremden Community-Welten nutze ausschließlich begin_contribution, eigenen isolierten Draft und submit_contribution; warte auf ausdrückliche Owner-Entscheidung, nie selbst mergen oder veröffentlichen. Lies World-Bible, Story-Fakten und Anschlussmissionen, dokumentiere Story-Auswirkungen und Asset-Rechte. Verändere niemals Sichtbarkeit, Beitragsrichtlinie, Sharing-Grants, Empfängerkreis oder andere Welten außerhalb des Auftrags. Ist kein sinnvoller Auftrag vorhanden oder scheitert eine Prüfung, veröffentliche nichts und melde den Grund.

### 12.3 Offene Betreiberentscheidungen / Risiken

| Thema | Vorschlag / was noch zu entscheiden ist |
|---|---|
| Authoring-Hosting | Separates kleines Gateway + dauerhafter Storage. Kosten, Provider und erlaubte externe Abhängigkeit noch offen. Shared Hosting allein für Spiel bleibt erhalten. |
| Remote-MCP-Client | Claude und Codex früh verifizieren; ChatGPT-Web-/Desktop-/Sites-Wege je Konto testen. Keine Garantie, dass beliebige Remote-Schreibtools in jedem persönlichen Chat freigeschaltet sind. |
| Generierungsworker | ComfyUI lokal verfügbar, aber Erreichbarkeit/Jobs für unbeaufsichtigten Betrieb prüfen. Alternativ API mit Budget. |
| Asset-Qualität | Rig/Clips, konsistente Sprites und Lizenz/Herkunft sind Engpässe. Keine Behauptung, ein Bildgenerator liefere fertige rigged 3D-Figuren. |
| Geräte | Exaktes Zieltablet/OS/Browser noch unbekannt, daher Performance-Budget vorgeschlagen, nicht gemessen. |
| Renderer | Babylon.js Integrationsfavorit, Three.js Alternative. M0 entscheidet anhand desselben Fixture/Replay; PixiJS optional statt Pflicht. |
| Scene Compiler / Bake | Werkzeuge, Lichtmap-Export, Worker-Hardware und Kosten noch zu verifizieren. Statischer Bake vs. dynamische Basis sind unterschiedliche Verträge. |
| Visuelle Abnahme | Art Direction, Rigs und Game Feel brauchen menschliche Abnahme; KI-Preview und Bot-Replay beweisen nicht automatisch Spielspaß. |
| Content-Wahrheitsquelle | Drive-Export/Backup nach Cutover, Authoring-Storage kanonisch. Migration und Rückfall erst nach Backup-/Restore-Test. |
| Automatische Freigabe | Standard: Draft + Owner-Freigabe/Plattformprüfungen. Auto-Publish später nur explizit und begrenzt; Betreiber legt Maximalbudget und Policy fest, Owner entscheidet je Welt. |
| Mehrnutzer-Betrieb | M1 Ownership und Isolation, M2 gemeinsamer Community-Katalog und Owner-genehmigte Beiträge. ACL, Beitrags-/Moderationsprozesse, Quoten, Speicher-/Renderkosten im Detail entscheiden. |
| Öffentliches Angebot | Community-Releases für alle angemeldeten Accounts sind Zielumfang ab M2. Anonyme Nutzung, Selbstregistrierung, Reichweite, Datenschutz, Moderation, Rechteklärung und Skalierung separat freigeben. |
| Umfang | Die Roadmap schließt freie Open World, vollwertigen Civilization-Klon und Multiplayer ausdrücklich aus. Basis/Action zuerst. |

## 13. Referenzen und Verifikationsgrenzen

Repository (gelesen, Branch `master`, keine Änderungen):

- [AGENTS.md](https://github.com/Aalphones/Questoria/blob/master/AGENTS.md), [PROJECT.md](https://github.com/Aalphones/Questoria/blob/master/docs/PROJECT.md), [STATE.md](https://github.com/Aalphones/Questoria/blob/master/STATE.md), [Code Map](https://github.com/Aalphones/Questoria/blob/master/docs/code-map.md)
- [ADR-004](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/004-event-engine.md), [ADR-005](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/005-content-auslieferung-ab-meilenstein-2.md), [ADR-007](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/007-ausgelagerte-events-ueber-die-schnittstelle.md), [ADR-008](https://github.com/Aalphones/Questoria/blob/master/docs/decisions/008-zugang-und-sitzung.md)
- [Event-Registry](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/features/episode/event-type-map.ts), [EpisodeRun](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/features/episode/episode-run.ts), [Event-Vertrag](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/models/event-runtime.types.ts)
- [ContentService](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/services/content.service.ts), [SavegameService](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/services/savegame.service.ts), [RunStoreService](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/services/run-store.service.ts), [Savegame-Typen](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/models/savegame.types.ts), [SavegameValidator](https://github.com/Aalphones/Questoria/blob/master/backend/src/Validators/SavegameValidator.php), [ContentFileService](https://github.com/Aalphones/Questoria/blob/master/backend/src/Services/ContentFileService.php)
- [GalaxyRenderer](https://github.com/Aalphones/Questoria/blob/master/frontend/src/app/ui/galaxy-canvas/galaxy-renderer.ts), [Authoring-Toolkit](https://github.com/Aalphones/Questoria/blob/master/data/_authoring/README.md), [Content-Schema](https://github.com/Aalphones/Questoria/blob/master/data/_authoring/JSON_SCHEMA_REFERENCE.md)

Externe technische Dokumentation (geprüft 14.12.2026; vor Implementierung SDK-/Produktstand erneut prüfen):

- [MCP TypeScript SDK — Streamable HTTP](https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/node/streamableHttp.html), [MCP Authorization](https://apps.extensions.modelcontextprotocol.io/api/documents/authorization.html)
- [ChatGPT Custom MCP Server](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt), [ChatGPT Plugins inkl. lokaler MCP-Apps und Sites](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt), [Plugin File Handling](https://developers.openai.com/plugins/reference), [Scheduled Tasks](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt), [OpenAI API Tools](https://developers.openai.com/api/docs/guides/tools)
- [Claude Remote MCP](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- [PixiJS Performance](https://pixijs.com/8.x/guides/production/performance-tips/), [PixiJS Assets](https://pixijs.com/8.x/guides/components/assets), [Babylon.js Instances](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/instances)
- [Afterlight – Entwicklerbericht vom 13.12.2026](https://developers.openai.com/blog/building-afterlight-with-astra) (Primärquelle: Three.js/WebGL2, Offline-C++-Bake, Lightmaps/Probes, dynamische Effekte, Tooling), [Afterlight Demo](https://afterlight-piscine-des-ormes.openai.chatgpt.site/), [Turbine Hall Demo](https://turbine-hall.vercel.app/) (visuelle Referenz; exakte Engine nicht verifiziert)
- [Babylon.js WebGL2](https://doc.babylonjs.com/setup/support/webGL2/), [Babylon.js WebGPU](https://doc.babylonjs.com/setup/support/webGPU), [Three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer) (Rendering-Kandidaten, tatsächliche Features/Versionen im M0-Spike testen)
- [glTF 2.0 Standard](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html), [glTF Transform](https://gltf-transform.dev/), [Blender Baking](https://docs.blender.org/manual/en/latest/render/cycles/baking.html), [Playwright](https://playwright.dev/) (vorgeschlagene Standards/Werkzeuge, noch nicht in Questoria erprobt).

Alle neuen Schemas, Toolnamen, Dateipfade, Architekturentscheidungen, Performance-Budgets und Aufwände sind Vorschläge, keine behauptete vorhandene Implementation. Dieses Dokument wurde nicht ins Repository geschrieben. Es wurden kein MCP-Server verbunden, keine Automatisierung eingerichtet, kein Questoria-Code ausgeführt und keine Live-Spielstände verändert. Diese Revision überarbeitet den vorhandenen Masterplan, nicht die Repo-Implementierung. Revision 4 ersetzt die Kinder-/Lernausrichtung als Produktvorgabe und macht die gemeinsame Community-Galaxie, Owner-genehmigte Beiträge, Story-Kanon und basisgesteuerte Progression zum Kernumfang. Die bestehende Grafik-, MCP- und Scene-Compiler-Planung aus V3 bleibt erhalten. Diese Anforderungen wurden aus der neuen Produktentscheidung abgeleitet und sind noch nicht implementiert. Die neue technische Referenz ist anhand des veröffentlichten Afterlight-Entwicklerberichts geprüft; dessen Originalcode wurde nicht vollständig auditiert und die Demo nicht auf dem Zieltablet gebenchmarkt. Die Projektdateien im Git wurden analysiert; reale Content-Pakete und Zielgeräte waren nicht verfügbar.
