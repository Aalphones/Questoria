# Phase 15 · Zwei Basiswelten und ein Beitrag

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · [Teilplan für Beispiele](../2026-12-18_m3-dynamische-spielmechaniken/phase-5-missionen.md), T/{README,CLIENTS,ASSET_REQUIREMENTS}.md, B/Authoring/{Contributions,MergePlan}.php. Neue eigenständige Inhalte ausschließlich über lokales MCP. Definitionen und reproduzierbare Eingaben unter T/examples/m3/ ohne reale Zugangsdaten sichern.

## Umsetzung

- [x] Die Kennungen M1 bis M4 in dieser Phase bezeichnen die vier Missionen der Referenzwelt. Für beide Welten alle Texte und Medien aus eigenen oder zur Nutzung freigegebenen Quellen beziehen. Vor dem ersten Bild den jeweiligen englischen Stilsatz im Weltentwurf speichern und unverändert in jeden Bildauftrag übernehmen.
- [x] Referenzwelt „Signalhafen“ vor Bildern mit englischem art_style, Kanon, Figuren, zwei Gebietskarten Hafen und Insel, Dialogen, Aufgaben, Icons, Gebäudeansichten und Ton anlegen. 4×3 Raster, alle Gebäude 1×1 und jeweils höchstens einmal. Je 20 Lagerplätze für Holz, Stein und Glas. Start nur HQ Stufe 1 bei (0,0). Fünf Typen mit belegbaren Effekten. Werkstatt produziert 1 Glas pro Minute, Stufe 2 für 2 Holz alle 30 Sekunden. Lager für 2 Holz erhöht alle Grenzen um 5. Steinbruch für 2 Holz produziert 1 Stein pro Minute. Sägewerk für 2 Stein produziert 1 Holz pro Minute. Nur Werkstatt braucht einen Bauplan.
- [x] Pflichtpfad ohne optionale Käufe dokumentieren. M1 „Der Sturm“ sichert den Bauplan und 6 Holz, Wiederholung 3 Holz. Werkstatt bei (1,0) für 4 Holz errichten. M2 „Der Kai“ verlangt M1 und Werkstatt, liefert 4 Stein, wiederholt 2 Stein. Nach zwei Minuten 2 Glas einsammeln. HQ 2 kostet 2 Holz, 4 Stein und 2 Glas. Rest jeweils 0. Insel verlangt M2 und HQ 2. M3 „Das Leuchtfeuer“ vergibt eine bebilderte Medaille. M4 „Die Heimkehr“ setzt M3 voraus und gibt einen Kompass. M3 und M4 wiederholt je 1 Holz. Optionales Bauen vor dem HQ durch wiederholbare Quellen ausgleichen.
- [x] Zweite unabhängige Welt „Wolkengarten“ mit eigener Bildsprache und IDs, 3×3 Raster, Startpavillon, Quelle und Saatgut gestalten. Erste Mission gibt Plan und 3 Saatgut, erneut 1. Quelle kostet 2 Saatgut und erzeugt 1 Wasser pro Minute. HQ 2 für 1 Saatgut und 1 Wasser öffnet zweite Karte mit Abschlussmission und Medaille. Beide Kapazitäten 10. Bei einem Folgerelease Gebäudesprite, Belohnungsbild und Medaillengrafik per MCP ersetzen. Kein neuer Build.
- [x] Mit separatem Beitragenden an Signalhafen nach M4 eine Anschlussmission samt erreichbarer Vergabe erstellen. Negativentwurf mit eigenem Bauplan hinter dem davon abhängigen Tor ablehnen. Vorschau, Eigentümerprüfung, Merge und lokal aktiviertes Folgerelease belegen. Beispieldefinitionen, Medienherkunft, erwartete Salden und Report je Revision im Toolkit festhalten.

## Abnahmekriterien

- [x] Beide Welten sind aus den dokumentierten MCP-Eingaben spielbar. Zweites Profil hat eigene Startwerte. Medaille, Gegenstand und Anschlussmission sind ohne erneuten Erstbonus zugänglich.
- [x] Drei dynamische Beispielmissionen bleiben separat reproduzierbar. Keine neue Welt-, Figuren- oder Aufgabenlogik im Programmcode.

## Report-Back

Lokal abgeschlossen, nicht gepusht, nicht deployt. Prüfkette `tools/check.ps1` (PHP-Syntax, PHP-Stil, Angular-Lint, Build) endete nach dem letzten Edit mit Exit 0. Programmcode (Frontend, Backend) blieb unverändert, es gibt keine neue Welt-, Figuren- oder Aufgabenlogik. Die Welten stehen allein in `data/_authoring/examples/m3/`, der Lauf in `tools/m3/`.

### Umsetzung

- **Eingaben:** [Signalhafen](../../../../data/_authoring/examples/m3/signalhafen.json), [Wolkengarten](../../../../data/_authoring/examples/m3/wolkengarten.json), [Beitrag](../../../../data/_authoring/examples/m3/signalhafen-beitrag.json), [Negativentwurf](../../../../data/_authoring/examples/m3/signalhafen-beitrag-negativ.json) und [Folgerelease](../../../../data/_authoring/examples/m3/wolkengarten-folgerelease.json) als `apply_changes`-Operationen mit Medienliste und erwarteten Salden. [README](../../../../data/_authoring/examples/m3/README.md) beschreibt Ablauf, Salden, Berichte je Revision und Eigenheiten, [medien.json](../../../../data/_authoring/examples/m3/medien.json) Herkunft, Lizenz, Stilsatz, Prompt und Seed je Medium.
- **Signalhafen:** Englischer `art_style` zuerst im Weltobjekt, Kanon (Bibel, zwei Bögen, Fakt), zwei Figuren, Karten Welt/Hafen/Insel, Hintergründe, vier Missionen mit Dialog und Aufgabe, Raster 4 × 3, fünf Gebäudetypen mit Sprites, Icons und Medaille mit Bild und gesprochenem Satz. Zahlen wie in der Checkliste.
- **Wolkengarten:** eigene Bildsprache (Aquarell), eigene IDs, Raster 3 × 3, Startpavillon, Quelle, Saatgut und Wasser, zwei Karten, Medaille. Der Folgerelease ersetzt Quellenbild, Belohnungsbild und Medaillengrafik per `apply_changes`, ohne Frontend-Build und Backend-Deploy.
- **Beitrag:** Konto `sh-beitrag` mit Spielrecht (`share_world`) und Beitragsrichtlinie. Der Negativentwurf scheitert an der Vollprüfung, der positive Beitrag ergänzt Gebiet Echobucht und die Mission „Das Echo“.
- **Medien:** 50 Dateien: 42 Bilder mit Krea 2 Turbo (Stilsatz wörtlich vor jedem Prompt, vom Skript `mediagen` geprüft), 7 Icons abgeleitet aus Gebäudebildern, 1 gesprochener Satz mit der Windows-Sprachausgabe. Dreizehn Bilder wurden mit schärferem Prompt neu erzeugt, weil Szenenreste im Freistellen hängen blieben. Jedes Bild wurde angesehen, bevor es ins Spiel ging.
- **Lauf:** `tools/m3/run.sh` baut alles in der Wegwerf-Datenbank und spielt beide Welten mit `catalog.rules.ts` und `world-actions.ts` durch (esbuild-Bündel, Angular durch Stummel ersetzt).
- **Toolkit:** Abschnitt „Zwei Basiswelten und ein Beitrag“ in `data/_authoring/README.md`, Verweis in `schemas/README.md`, Zeile in `docs/code-map.md`.

### Belege

| Abnahme | Beleg |
|---|---|
| Beide Welten aus den dokumentierten Eingaben spielbar | Lauf mit den echten Medien: Signalhafen und Wolkengarten gebaut, `validate_draft` full je 0 Blocker (nur `path_wait`), beide Welten veröffentlicht. Probe mit Browser-Regeln: 41 Prüfungen bestanden. |
| Pflichtpfad Signalhafen | Holz 6 und Bauplan, Werkstatt −4 (Holz 2), Stein 4, nach 2 min Glas 2, Zentrale 2 auf 0/0/0, Insel offen, Medaille (mit Bild und Ton), Kompass. Wiederholungen +3 Holz, +2 Stein, +1 Holz, +1 Holz. |
| Gebäudewirkungen | Lagerschuppen hebt die Grenze über 20, Steinbruch +1 Stein/min, Sägewerk +1 Holz/min bei −2 Stein, Werkstatt Stufe 2 +2 Glas in 60 s, jedes Gebäude nur einmal. Werkstatt ohne Bauplan abgelehnt. |
| Wolkengarten | Saatgut 3 → 1 nach Quelle, Wasser 1 nach 1 min, Pavillon 2 auf 0/0, zweite Karte, Medaille. Folgerelease: Wechsel verträglich, anderes Quellenbild, Bestand unverändert. |
| Zweites Profil mit eigenen Startwerten | Profil B startet mit leerem Bestand, eigener Zentrale und ohne Medaille. Profil A behält seine. |
| Medaille, Gegenstand, Anschlussmission ohne erneuten Erstbonus | Nach Wechsel auf den Folgerelease: Echo offen und erstmals +2 Glas, danach +1 Holz. Medaille und Kompass bleiben bei je 1, M1 vergibt nur noch +3 Holz. |
| Negativentwurf abgelehnt | `prerequisite_cycle` (Mission → Bauplan → Mission), `submit_contribution` antwortet `validation_failed`. |
| Vorschau, Prüfung, Übernahme, Folgerelease | `get_contribution` (Medienrechte `own`, keine Konflikte), `preview_draft` samt `get_preview_report` (0 Blocker, nicht veraltet), `review_contribution` approve, `merge_contribution`, Vollprüfung, `submit_for_review`, `publish_release`. `list_releases`: neuer Release aktiv, erster inaktiv. |
| Drei Referenzmissionen separat reproduzierbar | `schemas/v2/referenzmissionen.json` unverändert, Bau mit `tools/m3/build.php`: 0 Blocker, nur `limited_coverage`. |
| Keine neue Logik im Programmcode | `git diff --stat` nennt nur Doku, Beispiele und `tools/m3`. |

### Befunde im Ablauf

- Ein Beitragender kann ein im Weltobjekt eingebettetes Gebiet nicht ersetzen (`not_found`), und die Etappenkarte nur, wenn der Eigentümer sie zusätzlich als eigenes Objekt angelegt hat. Das Beispiel macht es so, das Toolkit sagt es. Kein Code geändert.
- Ein Beitragender braucht das Spielrecht (`share_world`), vorher antwortet `begin_contribution` mit `not_found`.
- Lagerplätze, die ein Gebäude für seine Ausgabe reserviert, zählen nicht als frei: Mit Sägewerk bleibt Holz bei 24 statt 25.

### Grenzen

- Kein Browserlauf. Die Rechnung nutzt die Regeln des Browsers in Node, die Werkzeugschicht wird direkt aufgerufen (ohne HTTP und OAuth). Das steht als Eintrag für Phase 16 in FINDINGS.
- Medien über 256 KB liefen in der Probe direkt in die Quarantäne statt per PUT auf die Upload-Adresse.
- Der gesprochene Satz stammt aus der Windows-Sprachausgabe, nicht aus Orpheus. Ein Hörtest steht aus.
- Die Mediendateien liegen lokal unter `data/themes/m3-beispiele/` (nicht in Git). Auf dem Server stehen sie erst nach Phase 17.
