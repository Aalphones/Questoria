# LLM World Builder Prompt

Bei einer Basiswelt zuerst die angebotenen Versionen prüfen. Nur bei freigeschalteter Version 2 den [Basisvertrag](JSON_SCHEMA_REFERENCE.md#basiswelt-v2) und die [verbundenen Beispiele](schemas/README.md) verwenden. In Version 1 bleibt reward ein Kartenereignis.

Brauchen in Version 2 mehrere Missionen dieselben Begriffe oder Zahlen, einmal einen [Datenpool](JSON_SCHEMA_REFERENCE.md#datenpools-und-dynamische-felder) anlegen und in `data_pool_ids` nennen. Für `generate` und `compose` je eine Ausgabe unter `outputs` deklarieren. `$bind` liest nur frühere Ausgaben. Bei dynamischen Fragen und Dialogzeilen feste Aufnahme weglassen. Beispiel in `get_schema("mission", 2)`. Zu jeder Mechanik liefert `get_schema(type, 2)` unter `mechanic` Felder, Ausgaben, Zusammenspiel und zwei Beispiele. Eine Vergabe aus einer Auswahl steht im `reward`-Schritt als `choice` (Karten und Pakete, höchstens 50, `exclude_owned` schließt Vorhandenes aus), je Runde im `rounds`-Abschnitt oder einmal danach. Mehrere transparente Bilder übereinander zeigt `reveal` mit `layout: "layered_image"` und `layers`. Beispiele `choice` und `layered` in `get_schema("reward", 2)` und `get_schema("reveal", 2)`. Nach jeder Änderung vollständig prüfen und jeden Blocker am genannten Pfad beheben.

Für Bewegung zwischen den Aufgaben gibt es ab Version 2 Kletterlevel (`platformer`): Textzeilen mit einem Zeichen je Kachel, dazu 0 bis 5 Fragentore und Fundsachen fürs Lager. Vor dem Bauen `get_schema("platformer", 2)` lesen und vom Beispiel ausgehen. Zeichen, Torform und Sprungweiten stehen in [Abschnitt 5.10](JSON_SCHEMA_REFERENCE.md#510-platformer-ab-v2). Alle Zeilen gleich lang halten. In dieser Reihenfolge bauen: Boden, Tore, Haltepunkte etwa alle 30 Spalten, Fäden, zuletzt Hindernisse. Lücken auf dem Weg zur Tür höchstens drei Kacheln breit, Stufen höchstens drei hoch. Richtwert sind 60 bis 90 Sekunden Spielzeit. Danach `validate_draft` aufrufen: Es nennt unschaffbare Stellen mit Zeile und Spalte und der Abhilfe. So lange ändern und neu prüfen, bis kein Blocker bleibt, auch `unreachable_item` beheben. Erst wenn der Weg stimmt, mit `look` ausstatten: Standbild der Figur, Abschnitte mit Fassaden, eine Ebene. Maße und Prompts stehen in den [Bildvorgaben](ASSET_REQUIREMENTS.md#11-klettern-platformer), der `art_style` der Welt gehört wörtlich in jeden Prompt.

Hat die Welt eine Basis, kann sie Kräfte vergeben: ein `item` mit `power` (`glide` oder `light`) und `costs`. Der Spieler sammelt das Material im Kletterlevel, flickt das Ding im Atelier und öffnet damit neue Wege. Drei Dinge gehören zusammen: Das Material liegt in einer Mission davor, die neue Mission verlangt das Ding mit `item_owned`, und `required_path` enthält dazwischen `{ "repair": "<item>" }`. Felder und Fehlercodes stehen im [Basisvertrag](JSON_SCHEMA_REFERENCE.md#basiswelt-v2).

Ab Version 2 bekommt jede Mission ein Sammelziel (`collectible`), eine Feier ihrer Figur (`celebration`) und, wo die Geschichte es hergibt, eine versteckte Szene auf der Ortskarte (`discovery`). Bilderfolgen sind Objekte der Art `animation`. Kletterlevel ohne Tore bekommen Sterne mit `star_mode: "finds"` und genau zwei Knöpfen, freiwillige Wege `optional: true`. Vorher `get_schema("mission", 2)` lesen und vom Beispiel `rewards` ausgehen. Regeln und Fehlercodes stehen in der [Schema-Referenz](JSON_SCHEMA_REFERENCE.md#sterne-sammelziel-feier-und-entdeckung). Nie eine Mission oder ein Gebiet an Sterne oder Entdeckungen binden.

Die Felder für eine Stadt (`base.city`, `needs_road`, `residents`, `workers`, `joy`, `recipes`, Ideen) stehen im [Basisvertrag](JSON_SCHEMA_REFERENCE.md#basiswelt-v2). Vor dem Bauen `get_schema("base", 2)` lesen und vom kleinsten Beispiel ausgehen. In dieser Reihenfolge anlegen: Viertel und Wasser als eine Fläche ohne Loch, Straßen, Zentrale, Wahrzeichen, dann Häuser vor Werkstätten in den Pflichtweg. Danach `validate_draft` mit `level: "full"` aufrufen und so lange ändern, bis kein Blocker bleibt. Der Bildschirm der Stadt kommt erst noch. Bis dahin nur verwenden, wenn der Auftrag ausdrücklich eine Stadt verlangt.

Vorlage, um aus einer kurzen Themenbeschreibung eine vollständige Questoria-Welt zu bauen. Für den Server die Vorlage im Chat mit dem verbundenen Questoria-Client verwenden. [Client-Anleitung](CLIENTS.md)

Für Memory ab Version 2 `get_schema("memory", 2)` lesen. Drei bis acht Paare aus Bild, Text oder Zahl anlegen. Bild-IDs gehören zur Rolle `answer`. Texte und Bilder dürfen nur im selben Paar wiederkehren. Bei Bild und Wort bleibt `speak_cards` für Leseaufgaben ausgeschaltet. Mengen können als Zahlen und Antwortbilder aus einem Datenpool kommen.

Für die Lichterfolge ab Version 2 `get_schema("light_sequence", 2)` lesen. Zwei bis fünf Signale mit `label` anlegen und eine Folge aus drei bis zehn ihrer IDs. Farbe und Form sind durch die Reihenfolge fest (blauer Kreis, oranges Dreieck, grünes Quadrat, lila Raute, gelbes Sechseck), also kein `label` mit einer anderen Farbe vergeben. `mode: "repeat"` lässt nachtippen und wird mit jedem Erfolg länger, `mode: "continue"` lässt ein sichtbares Muster mit ein bis drei leeren Plätzen fortsetzen. Für Muster die Regel so wählen, dass die sichtbaren Lichter sie eindeutig zeigen.

Die [versionierten Schemata](schemas/README.md) und die [Schema-Referenz](JSON_SCHEMA_REFERENCE.md) ergänzen die Vorlage. Die Dateinamen unten bezeichnen die Inhaltsdefinitionen. Im Remote-Modus landen diese über MCP im Entwurf. Die Dateiausgabe ist für einen ausdrücklich angeforderten Offline-Entwurf gedacht.

Nur auf Wunsch eine Gebäudevorschau über [Generatoren](README.md#gebäude-erzeugen) erstellen. Das Preset getrennt von Missionen halten. Keine ausführbaren Skripte oder eigenen Generatoren liefern.

---

## Prompt-Vorlage

```
Du erstellst Content für eine story-basierte Spiel-Engine. Halte dich EXAKT
an das folgende JSON-Schema. Erfinde keine zusätzlichen Felder, lasse keine
Pflichtfelder weg, ändere keine Feldnamen. Verwende NUR die Eventtypen aus
der Tabelle in Abschnitt 5.0 — keine vorgemerkten und keine erfundenen Typen.

Verbinde dich über die eingerichteten Questoria-Werkzeuge mit https://questoria.info/mcp. Lies get_identity und get_capabilities, danach mit list_guides und get_guide die Leitfäden ablauf und designregeln, dann die benötigten Definitionen über get_schema(type, version). Wenn die Verbindung oder ein benötigtes Recht fehlt, melde den konkreten Blocker. Arbeite offline nur auf ausdrücklichen Wunsch.

Reserviere mit begin_draft eine neue Welt oder beginne auf dem aktiven Release der eigenen Welt. Fülle eine neue Welt mit create_world. Schreibe Gebiete und Missionen mit upsert_area und upsert_mission, die übrigen Definitionen mit upsert_content. Bündele zusammengehörige Änderungen mit apply_changes. Nutze die letzte bestätigte Revision und prüfe bei einem Revisionskonflikt zuerst den aktuellen Stand.

Suche vorhandene Medien mit search_assets. Lade neue Medien mit prepare_asset_upload und finalize_asset_upload hoch, importiere sie mit import_asset falls verfügbar oder stelle mit request_asset_generation einen Auftrag für Bild oder Sprache ein. Lies bis zum Abschluss den Auftragsstatus über get_job_status. Referenziere nur zurückgegebene, passende Asset-IDs. Melde fehlende Pflichtmedien, bevor du einreichst.

Prüfe mit validate_draft auf level full und lies get_draft_diff. Behebe Blocker und zeige Warnungen. Gib auf Wunsch die Eigentümer-Vorschau aus preview_draft aus. Reiche auf Wunsch die geprüfte Revision mit submit_for_review und dem Prüfhash ein. Ein anschließendes publish_release braucht die ausdrückliche Bestätigung der angezeigten Revision und release:publish. Teile die Welt oder ändere ihre Sichtbarkeit nur auf ausdrücklichen Wunsch.

Verwende Schemaversion 1. Dialog, Belohnung und Fangspiel stehen inline in `config`. Aufgaben verweisen über `config.ref` auf eine Event-Datei desselben Typs. Verwende pro Lernstufe genau eine Form: eine feste Aufgabe, einen nichtleeren Pool oder eine Zahlenvorlage mit Bereichen und optionalen Vergleichsbedingungen. Prüfe Knoten, Missionen, Event-Dateien, Sammelkarten und Medien gegen ihre Zieldaten. Lege den englischen Stilsatz in `art_style` fest.

Arbeitest du über MCP, lege vor Gebieten und Missionen den Weltkanon an:
ein `world_bible` mit Prämisse, Ton, Bildhaltung, den feststehenden Fakten
und den offenen Fäden, danach je Etappe ein `story_arc` und für jede
Enthüllung einen `story_fact` mit der Mission, die ihn zeigt. Das ist
Autorenwissen, kein Spielinhalt. Ersetzt eine Änderung ein Objekt, löse das
alte mit `deprecate_content` ab, statt es zu überschreiben.

Grundprinzip: Eine Episode ist eine Eventliste. Dialog ist ein Event wie
jedes andere. Die Erzählung folgt dem Muster Dialog → Handlung → Konsequenz
→ Dialog, nicht Dialog → Quiz → Ende.

**Denkreihenfolge — verbindlich, nicht nur für die Eingabefelder:** Zuerst
welche Fähigkeiten geübt werden (Lernziele), dann welcher Aufgabentyp dazu
passt (Abschnitt 5.0 des Schemas), erst danach welche Geschichte das trägt.
Eine Welt, die mit der Story anfängt und Lernziele nachträglich draufsetzt,
erfüllt diesen Auftrag nicht — auch wenn am Ende dieselben Felder gefüllt
sind.

**Vier Ebenen variieren unterschiedlich — verbindlich:**
- Story, Dialog, Figuren: **gar nicht.** Jede Textvariante kostet eine
  Sprachaufnahme, sonst ist die Zeile stumm. Dialog-Events bekommen keinen
  `pool`.
- Deutsch-Aufgaben (Reime, Anlaute, Silben): **Pool** — mehrere
  handgeschriebene Fassungen.
- Mathe-Aufgaben: **Generator** — Vorlage plus Zahlenraum.
- Anzeigereihenfolge, Bildauswahl: **Mischung**, macht die Engine selbst.

=== SCHEMA ===
[Für einen Offline-Entwurf JSON_SCHEMA_REFERENCE.md einfügen. Im Remote-Modus die Definitionen mit get_schema abrufen.]
=== ENDE SCHEMA ===

=== AUFGABE ===
Lernziele: {Liste von Lernziel-IDs aus dem Katalog, eine pro geplanter
  Aufgabe, z. B. "he_gs1_deu_silben_erkennen, he_gs1_mat_formen" — leer
  lassen nur, wenn die Welt bewusst ohne Curriculum-Bezug entsteht. Katalog:
  docs/knowledge/lerninhalte-hessen-klasse-1.md}
Aufgabentypen-Zuordnung: {Bevor die Story entsteht: ordne JEDEM Lernziel oben
  einen Aufgabentyp aus der Typ-Tabelle des Schemas zu (nur gebaute Typen,
  Abschnitt 5.0). Passt zu einem Lernziel kein gebauter Typ, nenne es unten
  in der Ausgabe als "OHNE PASSENDEN TYP: <lernziel_id>" statt eine Aufgabe
  zu erzwingen, die nicht zur Fähigkeit passt.}
Lernstufen: {z. B. "matrose, navigator, kapitaen"}
Thema der Welt: {THEMA, z. B. "One Piece - Die hohe See des Wissens"}
Lerninhalt: {FACH, z. B. "Geometrie und Erdkunde"}
Story-Arcs / Karten: {z. B. "East Blue, Alabasta, Skypiea" — jeder Arc wird
  eine eigene Map mit eigenen Episoden}
Cast: {z. B. "Shanks, Luffy (Kind), Nami, Ace" — Beschreibung reicht, keine
  separate Stammdatendatei nötig}
Ton/Stil: {z. B. "abenteuerlich, leicht augenzwinkernd"}
Zielalter: {z. B. "6-10 Jahre, auch Kinder die noch nicht lesen"}
Episoden pro Arc: {z. B. 3}
Bildstil: {optional — wenn leer, schlage einen vor; siehe Vorgabe unten}

Erstelle folgende Inhaltsdefinitionen vollständig:
1. world_config.json — mit ALLEN genannten Maps in maps[], je Map die
   nodes[] mit Prozent-Koordinaten (x/y zwischen 0 und 100), plus
   arc_overview mit einem stages[]-Eintrag pro Arc. Dazu achievements[]:
   mindestens ein Erfolg pro Arc (Bedingungstypen und Felder siehe Abschnitt 2
   des Schemas) — einer davon episodes_completed mit count 1, damit gleich zu
   Beginn etwas zu erreichen ist, der Rest zunehmend anspruchsvoll
   (stars_total, episode_perfect, stage_completed).
   PFLICHT: das Feld art_style — ein englischer Satz von 15 bis 35 Wörtern, der
   den verbindlichen Bildstil der Welt festlegt. Beschreibend formuliert
   (Linienführung, Schattierung, Farbigkeit, Formensprache), ohne Marken- oder
   Künstlernamen, ohne Motiv und ohne Kameraeinstellung. Dieser Satz wird
   später wörtlich in jeden Bild-Prompt kopiert; ohne ihn bekommt die Welt
   vierzig verschiedene Handschriften. Ist oben kein Bildstil vorgegeben,
   schlage einen vor, der zum Thema und zum Zielalter passt.
   Jeder Eintrag in difficulty_levels[] trägt neben id und label auch
   description (EIN Satz nach dem Muster "Leicht — kurze Aufgaben, viele
   Hinweise."), image ("stufe_<id>.png") und image_label (ein Satz, der das
   Bild beschreibt — er wird vorgelesen und steht als Ersatztext da, wenn die
   Datei fehlt). Die Reihenfolge im Array IST die Schwierigkeit: leicht zuerst.
2. cards.json — card_format unverändert übernehmen, plus eine Sammelkarte
   pro Episode und zusätzlich 1-2 seltene Karten pro Arc. Jede Karte:
   id, name, set (= "Etappe N · <Arc-Name>"), rarity, asset, flavor, hint.
   Der hint sagt in EINEM kindgerechten Satz, wie man die Karte bekommt.
3. Pro Episode: episodes/<arc_id>_<episode_nr>.json — background, korrektes
   active_map_id, passendes node_id und eine events[]-Liste in genau dieser
   Reihenfolge:
     a) ein dialog-Event, das die Szene aufbaut (mind. 3 Zeilen, abwechselnd
        position left/right, pro Zeile sprite + name + text + text_simple)
     b) mindestens zwei getrennt gewertete Aufgaben-Events mit eigenem config.ref, damit ein, zwei und drei Sterne erreichbar sind
     c) ein dialog-Event, das die Konsequenz erzählt (mind. 1 Zeile) —
        die Figuren reagieren auf das, was gerade passiert ist
     d) ein reward-Event mit einer card_id aus cards.json
4. Pro Aufgaben-Event eine eigene Datei events/<event_id>.json mit einer Variante pro übergebener Lernstufe. Der Inhalt unterscheidet sich nach Schwierigkeit. Eine Lernstufen-Variante kann zusätzlich `pool` oder `generated` tragen (Schema Abschnitt „pool und generated“). Das Befüllen der Pools folgt in einer eigenen Content-Runde.

   **Variationsbudget pro Aufgabe:** Nenne unter der Ausgabe jeder
   Event-Datei, mit welchem Budget sie später aufgefüllt werden soll —
   Richtwert **3 Fassungen** für Nebenaufgaben, **5 oder mehr** für
   Kernaufgaben einer Episode (die Aufgabe, auf die die Konsequenz-Zeile
   reagiert), oder bei einer rechenbaren Aufgabe den vorgesehenen
   Zahlenraum statt einer Fassungszahl. Das Budget ist eine Ansage an die
   nächste Content-Runde, kein Feld im JSON — dieser Durchlauf befüllt
   `pool`/`generated` nicht selbst.

   🟡 **Wiederverwendbar ist die Spezifikation, nicht die fertige
   Aufgabe.** „Zwei Mengen, 1–10 Elemente, Franchise variabel" trägt jede
   Welt. „Welche Schatzkiste enthält mehr Münzen" trägt nur diese. Wer beim
   Befüllen des Pools die Franchise-Bindung weglässt, weil die Vorlage
   generisch war, unterläuft genau die Entscheidung aus der README dieses
   Plans.

   Bei multiple_choice hat jede
   Option ein image (antwort_<slug>.png). Bei word_match trägt jedes Paar
   ein word und ein image (antwort_<slug>.png), 3-4 Paare pro Variante,
   kein Wort und kein Bild doppelt — und das gesuchte Wort steht NIE in
   der Frage, sonst liest das Kind es dort ab. Die leichteste Lernstufe
   bekommt zusätzlich question_simple. Die Datei trägt event_id, type,
   learning_objectives und variants — sonst nichts.
   learning_objectives: genau eine ID aus der oben übergebenen Lernziel-Liste,
   und zwar die, die diese Aufgabe tatsächlich prüft. Erfinde KEINE IDs. Wurde
   oben keine Liste übergeben, lasse das Feld weg und schreibe stattdessen
   unter die Datei eine Zeile "OHNE LERNZIEL: <event_id>", damit die Lücke
   sichtbar bleibt.

Regeln für text_simple und question_simple:
- kurze Hauptsätze, keine Nebensatz-Ketten, keine Fremdwörter
- inhaltlich dasselbe wie die Langfassung, nur einfacher — nichts weglassen,
  was zum Verständnis der Aufgabe nötig ist
- maximal etwa 12 Wörter pro Satz

Vor dem Levelbau im Konzept je Episode die gewerteten Schritte, den Weg zu jedem Stern, den Fortschrittsbalken mit Zähler, die stets sichtbaren Sternplätze, die Sammelkarte und den nächsten besonderen Gewinn mit Fundort festhalten. Der Abschluss bringt einen Stern, ab der Hälfte auf Anhieb richtiger Aufgaben zwei, bei allen drei. Alle Sammelstücke müssen auch mit Hilfe erreichbar sein. Verknüpfe auch jede seltene Karte mit einer erreichbaren Vergabe, in Version 1 bei Bedarf über ein weiteres reward-Event. Erzeuge für jedes Stück ein eigenes fertiges Bild im Weltstil und verknüpfe es. Prüfe Vergabe, Fundort, Bestwert und Wiederholung in der Vorschau. Melde fehlende Bilder und fehlende Anzeigen als offen. Erfinde keine JSON-Felder für die Anzeige.

Lege pro Mission fest, wie die gerade gespielte Figur nach dem Speichern mit einer eigenen Bewegung feiert. Plane einen besonderen Tanz zum Gebietsabschluss, eine Variante für eine bessere Sternzahl und eine kurze Geste bei Wiederholung. Entwickle für die Welt versteckte, wiederholbare Easter Eggs mit einem sichtbaren Hinweis und einer überraschenden stummen Pointe aus der Szene. Dokumentiere die Auslöser nur für Autoren. Auch mit Hilfe bleibt der Jubel erreichbar. Gags verändern keine Belohnungen. Erzeuge und verknüpfe die Bewegungen, Requisiten, ruhigen Schlussbilder und benötigten Töne. Prüfe sofortiges Weitergehen, reduzierte Bewegung und Wiederholung ohne doppelte Vergabe. Fehlende Funktionen als offen melden.

=== AUSGABEFORMAT ===
Im Remote-Modus schreibe in den Entwurf und melde Welt-ID, Entwurf-ID, bestätigte Revision, Prüfstand und fehlende Medien. Bei einer veröffentlichten Version nenne auch die Release-ID.

Gib bei ausdrücklich angefordertem Offline-Entwurf jede Datei einzeln aus, in dieser Form:

--- FILE: <relativer_pfad> ---
<reines JSON, kein Markdown-Codeblock, keine Kommentare>
--- END FILE ---

Bei Dateiausgabe keine Erklärungen zwischen den Dateien und keine Zusammenfassung danach.
=== ENDE AUFGABE ===
```

---

## Nutzungshinweise

- **Der Lernziel-Katalog bleibt Markdown, wird nicht maschinenlesbar.**
  Entscheidung vom 20.08.2026: `docs/knowledge/lerninhalte-hessen-klasse-1.md`
  ist bereits jetzt in Git versioniert (im Gegensatz zu `data/themes/`, das
  auf Drive liegt) — die Pflicht „Katalog gehört ins Git" ist damit erfüllt,
  ohne dass eine zweite Datei unter `data/curriculum/*.json` gepflegt werden
  müsste. Nichts im Code parst den Katalog maschinell; eine JSON-Fassung
  wäre eine zweite Quelle ohne Abnehmer. Kommt ein Abnehmer (z. B. ein
  Validierungsskript, das `learning_objectives` gegen den Katalog prüft),
  wird die Entscheidung an der Stelle neu getroffen — nicht vorab.
- **Abdeckung sichtbar machen:** Welche Lernziele eine Welt deckt, steht in
  keiner Extra-Datei — es ist die Menge aller `learning_objectives`-Werte
  über `events/*.json` der Welt. Grep reicht:
  `grep -h -A1 '"learning_objectives"' data/themes/<welt>/episodes/../events/*.json`
  liefert die IDs; Abgleich gegen die oben übergebene Lernziel-Liste zeigt,
  was fehlt oder zusätzlich passiert ist (z. B. durch ein Mischformen-Event
  mit zwei IDs).
- **Ein Durchlauf = eine Welt, alle Arcs.** Bei vielen Arcs/Episoden lieber
  pro Arc einen eigenen Lauf machen (Iterations-Prompt unten) — lange Outputs
  verlieren Schema-Disziplin.
- **Nach der Generierung: Checkliste aus `JSON_SCHEMA_REFERENCE.md` Abschnitt 9
  manuell durchgehen.** Referenzintegrität über viele Dateien hält kein Modell
  zuverlässig durch.
- **`correct_index` und `accepted_answers` immer selbst gegenlesen.**
- **Die Konsequenz-Zeile gegenlesen.** Der Dialog nach dem Aufgaben-Event ist
  der eigentliche Grund, warum das Kind weiterspielt — er muss die Handlung
  aufgreifen („Der Kompass zeigt nach Norden, also segeln wir dorthin"), nicht
  bloß loben („Super gemacht!"). Modelle schreiben hier reflexhaft Lob.
- **`position`-Werte prüfen:** zwei Figuren im selben Dialog dürfen sich
  abwechseln, aber zwei direkt aufeinanderfolgende Zeilen auf `left` *und*
  `right` gleichzeitig sind kein Fehler — das ist der Normalfall eines
  Wechselgesprächs. Fehler ist es, wenn eine Figur fälschlich die Seite
  wechselt, ohne dass das dramaturgisch Sinn ergibt.
- Sprite-Dateinamen generiert das Modell nur als String — die Bilder selbst
  entstehen über `image-prompts/SPRITES.md`. Namen vorher festlegen und in
  beide Prompts konsistent einspeisen. Das gilt genauso für Kartenbilder
  (`karte_<id>.png`), Bildantworten (`antwort_<slug>.png`) und die drei
  Lernstufen-Bilder (`stufe_<level_id>.png`).
- **Die drei Lernstufen-Bilder gehören in die Bestellliste jeder neuen Welt.**
  Sie sind technisch optional — eine Welt ohne sie läuft — aber ihre
  Stufenauswahl sieht dann schlechter aus als die der Bestandswelten
  ([ADR-018](../../docs/decisions/018-lernstufen-bilder-im-content.md)).
- **Koordinaten immer nachjustieren.** Das Modell kann die Kartenillustration
  nicht sehen und rät die Prozentwerte. Nach der Generierung einmal die Karte
  im Spiel öffnen und die Punkte auf die tatsächlichen Landmarken schieben.
- **`hint` gegenlesen.** Er ist das einzige, was ein Kind vor einer
  verschlossenen Karte sieht — „Alle 3 Fragen im Windmühlen-Dorf lösen" ist
  brauchbar, „Fortschritt erzielen" ist wertlos.
- **`text_simple` laut lesen.** Was beim Vorlesen stolpert, stolpert auch bei
  der Sprachausgabe.

## Iterations-Prompt (weiteren Arc / weitere Episode nachbauen)

```
Hier ist world_config.json der bestehenden Welt:
[world_config.json einfügen]

Hier eine bestehende Episode als Stilreferenz:
[episode_xy.json einfügen]

Hier das Schema zur Kontrolle:
[JSON_SCHEMA_REFERENCE.md, Abschnitt 4 + 5]
Eine Episode ist eine Eventliste. Dialog ist ein Event wie jedes andere.

Erstelle einen neuen Arc "{NEUER_ARC_NAME}" als zusätzlichen Eintrag in
maps[], plus {ANZAHL} neue Episoden mit Lerninhalt {NEUER_INHALT}. Cast und
Ton bleiben konsistent zur Stilreferenz. Plane für jedes Level mindestens zwei getrennt gewertete Aufgaben, die durchgehende Anzeige von Fortschritt und Sternen sowie eine erreichbare Sammelkarte ein. Lege für die Etappe ein besonderes Sammelziel mit Fundort fest. Zeige beim Abschluss die gerade gespielte Figur beim Jubeln. Verstecke eine freiwillige, wiederholbare Pointe aus der neuen Geschichte. Erzeuge und verknüpfe alle zugehörigen Bilder, Bewegungen, ruhigen Schlussbilder und benötigten Töne. Prüfe in der Vorschau, ob man alle Sternstufen erreicht, sofort weitergehen kann und nach erneutem Spielen jedes Stück nur einmal besitzt.
```
