# Asset Requirements

## Erfolgsanimationen und Easter Eggs

Für jede [Jubel- und Fundszene](README.md#erfolgsanimationen-und-easter-eggs) die Figur aus der Mission, Bewegung, Requisite, sichtbaren Hinweis und ruhiges Schlussbild in der Bedarfsliste führen. Beim Bau die passenden Posen oder Bewegungsclips und alle benötigten Requisiten im Weltstil erzeugen, freigeben und mit der Szene verknüpfen. Wiederkehrende Tanzschritte je Figur gemeinsam nutzen. Für die Pointe eine eigene Reaktion vorsehen. Keine Schrift für das Verständnis voraussetzen.

Geräusche und gesprochene Zeilen getrennt planen, erzeugen und vor Einbau anhören. Das Standbild muss die Szene auch stumm und mit reduzierter Bewegung verständlich erzählen. Ein einzelnes Kartenbild ersetzt keine Figur in Bewegung.

| Feld der Folge (`animation`) | Rolle | Vorgabe |
|---|---|---|
| `frames[].sprite_asset_id` | `sprite` | Freigestellte Figur, 1 bis 24 Bilder zu je 80 bis 3000 ms, zusammen höchstens 10 Sekunden. Alle Bilder einer Folge in derselben Größe und mit den Füßen auf derselben Höhe, sonst springt die Figur |
| `still_asset_id` | `sprite` | Schlussbild, erzählt die Pointe allein |
| `sound_asset_id` | `sfx` | Kurzes Geräusch, freiwillig. Es ersetzt den Abschlussklang der Welt |
| `description_audio_path` | `voice` | Der Satz aus `description`, gesprochen |
| `discovery.illustration` | `illustration` | Freigestelltes Motiv am Kapitelpfad, klein erkennbar |

## Basis und Belohnungen in v2

Für jedes [Sammelziel](README.md#sterne-fortschritt-und-sammelziele) schon im Konzept eine Medienzeile mit Mission, Vergabe, Motiv, Rolle und Zielformat anlegen. Beim Bau das eigene Motiv mit dem wörtlichen `art_style` der Welt erzeugen, die fertige Datei prüfen und die zurückgegebene Asset-ID am Sammelstück eintragen. [Sammelkarten](#5-sammelkarten) erhalten ein fertiges Kartenbild (Rolle `card`, 630 × 880 px), Medaillen und [Erfolge](#6-erfolgs-icons) ein eigenes erkennbares Symbol (Rolle `achievement`, 128 × 128 px). Vor Freigabe jedes Motiv klein in der Sammlung und groß nach dem Öffnen prüfen. Platzhalter, ein bloßer Bildauftrag oder ein Paketbild erfüllen diese Vorgabe nicht.

Mit `request_asset_generation` und `world_id` können Chat-Clients ohne Dateizugriff Bilder oder Sprachaufnahmen für eine spielbare Welt beauftragen. `search_assets` listet Weltmedien und Medien des aktiven Releases. Bei Upload und Import bezeichnet genau eine ID das Ziel. `world_id` speichert für alle mit Spielrecht, `draft_id` für einen eigenen Entwurf und `job_id` für eine aktive Worker-Leihe. Vorbereiten und Abschließen verwenden dieselbe ID. Hochladende und Betreiber können Weltmedien über `remove_shared_asset` sperren.

| Feld | Upload, Import und Prüfung | Auftrag | Motiv |
|---|---|---|---|
| `icon_asset_id` | `achievement` | `icon` | Einzelmotiv, mittig, Ziel 128 × 128 |
| `levels[].sprite_asset_id` | `sprite` | `sprite` | Freigestelltes Gebäude schräg von oben ohne Bodenplatte, Breite nach Grundfläche (`city_sprite.py`). `sprite_base` neben dem Feld sagt, wo die Ecken der Grundfläche im Bild liegen; ohne füllt das Bild die Breite und die untere Mitte ist die vordere Ecke. Je Stufe ein eigenes Bild, sonst sieht niemand den Ausbau (`same_level_art`) |
| `city.landmarks[].ruin_sprite_asset_id` | `sprite` | `sprite` | Dasselbe Bauwerk verfallen, gleicher Blickwinkel und gleiche Maße wie Stufe 1 |
| `city.ground_asset_id`, `city.road_asset_id` | `texture` | kein Auftrag, hochladen | Kachelbarer Boden und Straßenbelag, von oben gesehen, ohne Schatten, 512 × 512. Eine Kachel deckt knapp fünf Felder Boden oder gut zwei Felder Straße. Der Boden ist eine ruhige Fläche, die Straße hebt sich davon ab und läuft auch unter Gebäude an der Straße. `city.paving_asset_id` wird nicht mehr gezeichnet |
| `city.water_asset_id` | `texture` | kein Auftrag, hochladen | Kachelbare ruhige Wasserfläche, 512 × 512, ohne Verlauf und ohne Ringe. Eine Kachel deckt gut drei Felder |
| `city.shore_asset_id` | `texture` | kein Auftrag, hochladen | Ufermauer gerade von vorn, waagerecht nahtlos, etwa 768 × 250. Dasselbe Bild belegt die Deckplatten |
| `city.water_details[].detail_asset_id` | `sprite` | kein Auftrag, hochladen | Ein freigestelltes Ding schräg von oben, 192 bis 320 px breit (Ente, Boot, Seerosen). Ein Fisch von oben, Kopf nach unten links |
| `city.music_asset_id` | `music` | kein Auftrag, hochladen | Ruhige Musik, die sich nahtlos wiederholt ([Abschnitt 12](#12-musik-und-geräusche)) |
| `description_audio_path` an Gebäude und Ding | `voice` | `voice` | Der Satz aus `description`, gesprochen |
| `galaxy_entry.cover` | `cover` | `cover` | Weltinsel, freigestellt, schräg von oben, klein erkennbar |
| `galaxy_entry.logo` | `cover` | kein Auftrag, hochladen | Freigestellter Schriftzug der Welt, quer, Ziel 640 × 260, freiwillig |
| `galaxy_entry.description_audio_path` | `voice` | `voice` | Der Satz aus `galaxy_entry.description`, gesprochen |
| `base.atelier_asset_id` | `background` | `background` | Werkstatt von innen mit ruhiger Mitte, davor hängen die Dinge der Welt. Maße wie andere Hintergründe (Abschnitt 1) |
| `package.image_asset_id` | `answer` | `answer_image` | Quadratisches Belohnungsbild, im Spiel noch nicht angezeigt |
| `package.feedback_asset_id` | `voice` | `voice` | Kurzer gesprochener Satz zum Ausgang (erster Abschluss oder Wiederholung) ohne feste Beträge, je Mission eine Aufnahme |
| `entries[].image_asset_id` im Datenpool | `answer` | `answer_image` | Quadratisches Bild des Elements |
| `entries[].audio_asset_id` im Datenpool | `voice` | `voice` | Gesprochenes Element |
| `$asset` in Werten und Metadaten | genannte `role` | zur Rolle passend | Weitere Bilder oder Töne eines Elements |

Immer die zurückgegebene Asset-ID verwenden. Die Auftragsrolle kann von der gespeicherten Rolle abweichen. Medien müssen für genau diese Welt und den Entwurf freigegeben sein. Die Vollprüfung kontrolliert Rolle, Dateityp, Größe und Hash. Mehrfach genutzte Medien stehen einmal in der Hashliste.

## Medien für einen offenen Entwurf

Die Verbindung braucht `assets:write` und Schreibzugriff auf den Entwurf. Für `get_capabilities(category: "limits")`, `search_assets` und `get_asset` zusätzlich `content:read` wählen. Unter `limits.asset_roles` stehen die zulässigen MIME-Typen und Bytegrenzen je Rolle. `remaining_asset_bytes` berücksichtigt laufende Reservierungen des Kontos. Die folgenden Grenzen sind Vorgaben bis zur Messung in Phase 14. [Dateizugriff der einzelnen Clients](CLIENTS.md)

| Medium | Eingabe | Höchstgröße |
|---|---|---|
| Bild | PNG, JPEG, WebP bis 4096 × 4096 Pixel oder statisches SVG | 8 MiB |
| Ton | MP3 (`audio/mpeg`), Ogg (`audio/ogg`), WAV (`audio/wav`) | 10 MiB |
| Modell | GLB 2 (`model/gltf-binary`) mit eingebetteten Daten | 20 MiB |

1. `prepare_asset_upload(draft_id, role, mime, bytes, sha256?)` mit der exakten Länge und optional dem SHA-256 der Eingabe in Hex aufrufen. Die Antwort enthält `upload_id` und eine vertrauliche Einmaladresse. Die Frist von 600 Sekunden gilt bis zum Abschluss.
2. Entweder die unveränderten Bytes einmal per PUT an `url` senden oder bei höchstens 256 KiB den PUT auslassen und reines Base64 bei Schritt 3 mitgeben. Auch ein fehlgeschlagener PUT verbraucht die Adresse.
3. `finalize_asset_upload(draft_id, upload_id, metadata, idempotency_key, content_base64?)` aufrufen. Wiederholungen mit identischen Argumenten und demselben Schlüssel liefern das gespeicherte Ergebnis. Die zurückgegebene `asset_id` in den Entwurf eintragen.

Mehrere Dateien derselben Welt bzw. desselben Entwurfs oder übernommenen Auftrags können mit zwei Sammelaufrufen angemeldet und abgeschlossen werden. Anstelle der Dateifelder des Einzelaufrufs `files` mit bis zu 20 Einträgen angeben, die Ziel-ID bleibt außen:

```json
{"draft_id":"DRAFT","files":[
  {"role":"sprite","mime":"image/png","bytes":12345},
  {"role":"voice","mime":"audio/wav","bytes":23456}
]}
```

`prepare_asset_upload` liefert `items` in derselben Reihenfolge mit nullbasiertem `index`, `ok` und bei Erfolg `upload_id` und `url`, andernfalls Fehlercode und Pfad. Nur erfolgreiche Adressen einzeln per PUT bedienen. Danach `finalize_asset_upload` mit derselben äußeren Ziel-ID und `files` aus Einträgen `{upload_id, metadata, idempotency_key, content_base64?}` aufrufen. Jeder Eintrag hat einen eigenen Wiederholschlüssel. `items` enthält pro Datei das Ergebnis inklusive `asset_id` oder Fehler. Andere Dateien bleiben trotz eines Fehlers erhalten. Bei einem Wiederholungsversuch den konkreten Eintrag mit denselben Werten und demselben Schlüssel wiederholen. Die Kontingente und Hashprüfungen zählen je Datei, die gesamte MCP-Anfrage darf weiterhin höchstens 512 KiB groß sein; bei größeren Mengen PUT statt Base64 verwenden. Einzeldateiaufrufe bleiben unverändert.

Für `metadata.asset_id` 16 zufällige Bytes in 32 kleinen Hexzeichen und die Endung der Eingabe wählen (`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`, `.mp3`, `.ogg`, `.wav`, `.glb`). `roles` enthält mindestens die angemeldete Rolle, `tags` ist eine Liste, `origin` und `license` sind Pflichttexte. Optional sind `style_id` und `prompt_ref`. Für alle Rollen muss derselbe Dateityp zulässig sein. Der Server kodiert Rasterbilder ohne Metadaten nach WebP oder bei fehlendem WebP-Encoder nach PNG. Die ID bleibt gleich. SHA-256, Größe und ausgelieferter MIME-Typ beziehen sich auf die gespeicherten Bytes.

SVG erlaubt nur `svg g path rect circle ellipse line polyline polygon defs linearGradient radialGradient stop title desc` und statische Geometrie- und Farbattribute. Verweise nur als `#id` bzw. `url(#id)`. Skripte, Eventhandler, CSS, externe Quellen, DTD und `foreignObject` sind ausgeschlossen. GLB darf in Puffern und Bildern keine `uri` enthalten. Die Prüfung zählt unter anderem Dreiecke, Meshes, Materialien und Animationen.

Bei konfigurierten Importhosts ersetzt `import_asset(draft_id, source_url, role, metadata, idempotency_key)` alle drei Schritte. Der Import liefert synchron die ID. Nur öffentliche HTTPS-Quellen auf Port 443 verwenden. Höchstens drei Weiterleitungen innerhalb desselben Hosts sind erlaubt. Bei `ASSET_LIMIT_EXCEEDED` Dateigröße und verbleibende Quote prüfen.

## M1 – lokale Entwürfe

Alle Medienfelder einschließlich Ton enthalten ausschließlich die von der Mediensuche gelieferte Asset-ID mit Endung. Ordnerangaben unten beschreiben den Altbestand. Die Registratur bindet jede ID an eine Welt, einen Besitzer und zulässige Rollen. Die lokale Vorschau liefert nach Kontext- und Rechteprüfung geprüfte Bytes als Base64. Die Dateinamen der Schemabeispiele sind Platzhalter. Vor dem Schreiben durch passende IDs ersetzen.

Für die isolierte lokale Einrichtung aus `backend/bin/local-accounts.php` in PowerShell im Projektordner zuerst die Welt mit `begin_draft` reservieren. Bei gesetztem `QUESTORIA_LOCAL_A` und der zurückgegebenen Welt-ID in `$worldId` führt `php backend/bin/local-media.php fixtures a $worldId` die Registrierung aus. Weitere Aufrufe prüfen die vorhandenen Dateien und liefern dieselben IDs. Für B gelten `b` und `QUESTORIA_LOCAL_B`. Die Prüfung läuft mit `php backend/bin/local-media.php validate a $draftId $revision full` oder `fast`. Nur ein aktuelles `full` ohne Blocker eignet sich für den Export. PHP benötigt GD, fileinfo und Schreibzugriff auf `backend/storage/drafts`.

Die zwölf PNG-Farbflächen und der 440-Hz-PCM-Ton sind lokal erzeugte technische Beispiele ohne Fremdmaterial (CC0-1.0). Sie dienen der Referenzprüfung. Die nachfolgenden Gestaltungsvorgaben gelten für fertige Spielmedien.

Der Welttyp und die verwendeten Mechaniken bestimmen, welche Hintergründe, Charakter-Sprites, Audioaufnahmen, Kartengrafiken und Sammelkarten benötigt werden. Einheitliche Seitenverhältnisse halten die beiden festen Bühnenplätze im Dialog frei.

---

## Ordnerstruktur pro Welt

```text
/data/themes/<theme_id>/
├── world_config.json
├── cards.json
├── cover.webp
├── maps/
│   ├── map_<tile_id>.webp          ← eine Ausliefer-Kachel (1024×1024) je TileDef
│   ├── sprite_<station_id>.png     ← freigestelltes Stations-/Bauwerk-Sprite (512×512)
│   ├── <arc_overview_bg>.webp      ← Stimmungsbild der Kapitelauswahl
│   └── ep_<nr>.webp                ← Etappen-Illustration je Story-Arc
├── backgrounds/
│   └── <scene_name>.webp
├── sprites/
│   └── <character_id>/
│       └── <character_id>_<emotion>.png
├── answers/
│   └── antwort_<slug>.png          ← Bildantworten für den Vorlesemodus
├── cards/
│   └── karte_<card_id>.png         ← Sammelkarten, 630 × 880 px
├── achievements/
│   └── <icon>.png                  ← Erfolgs-Icons, 128 × 128 px
├── levels/
│   └── stufe_<level_id>.png        ← Lernstufen-Bilder, 512 × 768 px, optional
├── props/
│   └── <slug>.png                  ← Spielgegenstände (Ball, später Netz, Lasso), 512 × 512 px
├── audio/
│   └── voices/
│       ├── <character_id>_<episode_id>_<line_nr>.mp3    ← Dialogzeile, Event-Ansage
│       └── erzaehler_frage_<event_id>_<line_nr>.mp3     ← Fragetext einer Aufgabe
├── episodes/                       ← Eventlisten; Dialoge stecken hier drin
└── events/                         ← Aufgaben-Events mit Lernstufen-Varianten
```

**Weltunabhängig, deshalb außerhalb:** die zwei festen Ansagen der Engine
(Fortsetzen-Dialog, Erfolgs-Nachricht) liegen unter `data/audio/engine/`. Sie
gehören keiner Welt — läge eine davon in einer, fehlte sie in jeder anderen.

Kein eigener `dialogues/`-Ordner — Dialoge sind Events innerhalb der
Episodendatei, sonst nirgends. Kein eigener `characters/`-Stammdatenordner — Sprite,
Anzeigename und Text werden direkt pro Dialogzeile angegeben, eine
zentrale Charakterdatei wäre eine zweite Wahrheitsquelle ohne Mehrwert.

---

## 1. Hintergründe

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.webp` |
| Seitenverhältnis | 16:9 |
| Auflösung | 1920×1080, **Untergrenze 1280×720** — und die nur für vorhandenes Material |
| Inhalt | Szenerie OHNE Charaktere — die kommen als separate Sprites obendrauf |
| Stil | konsistent pro Welt, ein Look durchziehen |

**1280×720 ist keine Generierungsgröße.** Die kurze Kante liegt damit unter dem
Minimum der eingesetzten Bildmodelle — neu erzeugte Hintergründe entstehen
mindestens in 1536×864, siehe
[image-prompts/MODEL_SETTINGS.md](image-prompts/MODEL_SETTINGS.md). Die
Untergrenze gilt nur für Bilder, die schon existieren.

Bosskampf-/Dramatik-Varianten desselben Hintergrunds (z. B. „verdorben")
werden als eigene Datei gespeichert, gleicher Präfix:
`hafendamm.webp` → `hafendamm_corrupted.webp`.

---

## 2. Charakter-Sprites

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.png` mit Alpha-Kanal (echte Transparenz) |
| Seitenverhältnis | Hochformat, ca. 2:3 (z. B. 1024×1536) |
| Anker-Punkt | Charakter mittig im Frame, Füße nahe Bildunterkante |
| Bühnenplätze | genau zwei feste Positionen: `left`, `right` — keine freie Koordinatenwahl |
| Emotionsset (MVP) | `neutral`, `happy`, `worried`, `angry` — gebraucht wird, was der Content referenziert |

Die zwei festen Bühnenplätze sind eine Engine-Vorgabe, keine Asset-Vorgabe —
das Sprite selbst wird unabhängig von links/rechts erstellt, die Engine
spiegelt/platziert es passend zum gewählten Platz.

**Pflicht ist jedes Sprite, das eine Dialogzeile nennt** — fehlt die Datei zur
angegebenen `sprite`-Zeile, bleibt die Bühne an dieser Stelle leer. Die vier
Gefühle sind der Vorrat, aus dem Dialoge schöpfen, kein Soll pro Figur: Wer
nur `neutral` und `happy` spielt, bestellt auch nur die beiden. `pokemon`
(vormals `pokemon_lesen`) kommt nach Phase 7 mit 18 Sprites für zehn Figuren
aus — `bisasam` trägt als einzige Figur das volle Vier-Emotionen-Set, weil der
Content alle drei nicht-neutralen Ausdrücke tatsächlich abruft; die übrigen
neun Figuren haben je zwei bis drei, exakt was ihre Dialogzeilen nennen (Stand
26.08.2026, gegen alle `episodes/*.json` geprüft). Alle vier Gefühle für jede
Nebenfigur auf Vorrat zu bestellen wäre Aufwand ohne Gegenwert.

---

## 3. Audio

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.mp3` (bevorzugt zum Ausliefern) oder `.wav` |
| Abtastrate | **24 kHz, mono** — die Ausgabe der eingesetzten Sprachmodelle |
| Bitrate | 96 kbps mp3 reicht für 24 kHz mono aus |
| Dateiname Dialog/Ansage | `<character_id>_<episode_id>_<laufende_nummer>.mp3`, Nummer dreistellig |
| Dateiname Fragetext | `erzaehler_frage_<event_id>_<laufende_nummer>.mp3` |
| Pflicht? | technisch optional — fehlt der Rückverweis, liest die Engine den Text über die Sprachausgabe des Geräts vor. **Eine fertige Welt hat überall eine Aufnahme**, die Gerätestimme ist der Notnagel, nicht der Normalfall |

Die `character_id` steckt nicht in der Dialogzeile, sondern im Sprite-Namen:
aus `shanks_neutral.png` wird `shanks`. Die laufende Nummer zählt alle
Dialogzeilen der Episode durch, bei 001 beginnend — über **alle**
`dialog`-Events hinweg, nicht pro Event neu. Hat eine Episode zwei Dialoge mit
je zwei Zeilen, sind das die Nummern 001 bis 004. Sonst kollidieren die
Dateinamen innerhalb einer Episode.

**Drei Arten von Aufnahmen, drei Rückverweise.** Was wohin gehört, steht in der
Schema-Referenz Abschnitt 6 als Tabelle; hier nur die Ablage:

| Art | Ordner | Rückverweis |
|---|---|---|
| Dialogzeile, Event-Ansage | `data/themes/<welt>/audio/voices/` | `audio_path` bzw. `intro_audio_path` |
| Fragetext einer Aufgabe | `data/themes/<welt>/audio/voices/` | `question_audio_path` (in der Event-Datei) |
| Feste Engine-Ansage | `data/audio/engine/` | keiner — der Dateiname steht als Konstante im Frontend |

Fragen tragen `frage_` im Namen, weil `event_id` und `episode_id` in getrennten
Namensräumen leben: ohne das Stück könnten zwei verschiedene Zeilen dieselbe
Datei treffen, und die zweite überschriebe die erste.

🟡 **Die Fragen-Nummer zählt Positionen, keine Identitäten.** Wird ein
Pool-Eintrag später **in der Mitte** einer Event-Datei eingefügt, verschieben
sich alle folgenden Nummern und jeder Rückverweis zeigt auf die Nachbarfrage.
Gegenmittel ist ein `--force`-Lauf über die betroffene Welt.

**44.1 kHz ergibt hier nichts.** Beide eingesetzten Sprachmodelle liefern
24 kHz; Hochrechnen fügt keine Information hinzu, nur Dateigröße. Aufwendig
selbst eingesprochenes Material darf höher liegen — dann bleibt die Datei, wie
sie ist.

Erzeugt werden die Dateien lokal mit den Skripten unter
[voice-tools/](voice-tools/README.md). Die schreiben Name, Ordner und den
Rückverweis `audio_path` selbst — von Hand benannt wird hier nichts.

---

## 4. Galaxie, Kapitelauswahl und Kapitelpfad

Die drei Bildschirme gelten für Abenteuer ([ADR-057](../../docs/decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)). Helden-RPGs zeigen ihre Kapitel im Helden-Hub. Einzelspiele verwenden nur die Galaxie und die Medien des Spiels. Die Lage von Inseln und Knoten berechnet das Spiel. [Vorlagen und Abnahme](image-prompts/WORLD_SCREENS.md)

**Pflicht je Welt:**

- Weltinsel (`galaxy_entry.cover`, 1024 × 1024, freigestellt)
- Logo (`galaxy_entry.logo`, quer, freigestellt)
- Beschreibung in einem Satz bis 160 Zeichen mit Aufnahme (`description`, `description_audio_path`)
- je Kapitel ein Hochformatbild (`arc_overview.stages[].illustration`, 1024 × 1536)
- je Kapitel mindestens drei Hauptmissionen mit Knotenbild (1024 × 1024), die letzte als `kind: boss`
- je Kapitel mindestens eine Truhe (`kind: reward`) mit freigestelltem Knotenbild

Das Stimmungsbild der Kapitelauswahl ist die Kachel der Übersicht (`arc_overview.tiles[].background`, 1024 × 1024, Rolle `map`). Kartenkoordinaten (`x`, `y`, `tile_id`) und die Gebietskacheln (`maps[].tiles[]`) bleiben im Format Pflicht und wirken nicht auf die Anzeige; eine einzige vorhandene Kachel je Gebiet genügt.

---

## 5. Sammelkarten

Fertige Kartenbilder, die als Belohnung freigeschaltet und auf DIN A4
ausgedruckt werden. Die Engine erzeugt sie nicht — sie liefert sie aus.

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.png` |
| Auflösung | **exakt 630 × 880 px** (63 × 88 mm bei 300 dpi) — Ausgabegröße |
| Dateiname | `karte_<card_id>.png`, `card_id` identisch zu `cards.json` |
| Inhalt | randlos bis zur Kante — die Karte wird vollflächig gedruckt und ausgeschnitten. Entweder steht lesbarer Text darauf, oder das Motiv läuft durch; ein leeres Band oder Namensfeld ist ein Fehler |
| Farbraum | sRGB |

Randlos heißt wörtlich: Der Druckbogen legt die Bilder ohne Rahmen in ein
3×3-Raster, und geschnitten wird auf der Linie. Wichtige Motivteile und Text
mindestens 3 mm (= 30 px) von der Kante weghalten, sonst schneidet die Schere
sie ab.

**Nie in 630 × 880 generieren.** Das liegt unter dem Minimum der eingesetzten
Bildmodelle — erzeugt wird in 1024 × 1432 (bzw. 1024 × 1440) und anschließend
verkleinert.

Ein passender Prompt für Kartenrahmen und Kartenmotiv liegt in
[image-prompts/CARDS.md](image-prompts/CARDS.md).

---

## 6. Erfolgs-Icons

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.png` mit Alpha-Kanal (echte Transparenz) |
| Seitenverhältnis | quadratisch, **128 × 128 px** |
| Dateiname | frei wählbar, steht als `icon` in `achievements[]` (Schema-Referenz Abschnitt 2) |
| Inhalt | ein einzelnes, kompaktes Motiv — die Engine schneidet das Icon zur Raute zu, wichtige Teile mittig halten |

## 7. Profil-Avatare

Anders als die Punkte 1–6: **nicht pro Welt**, sondern eine gemeinsame Auswahl
für die Profilanlage. Liegen deshalb nicht unter `data/themes/<theme_id>/`,
sondern eigenständig unter `data/avatars/` (selbe Drive-Ablage, eigene
NTFS-Junction — siehe `AGENTS.md` → Content-Repository).

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.png` mit Alpha-Kanal (echte Transparenz) — Ausnahme die sechs alten Platzhalter, die bleiben `.svg` |
| Seitenverhältnis | quadratisch, Ausgabegröße **512 × 512 px** |
| Dateiname | `avatar_<slug>.png`, Slug in `snake_case` ohne Umlaute, frei wählbar |
| Inhalt | Brustporträt einer Figur, mittig, blickt zur Kamera — die Oberfläche schneidet quadratisch zum Kreis zu (CSS `object-fit: cover`), Details also nicht zu nah an die Ecken |
| Stil | konsistent über alle Avatare hinweg, siehe Master-Prompt |

Neue Datei nach `data/avatars/` legen, Dateiname in `AVAILABLE_AVATARS`
(`frontend/src/app/models/auth.types.ts`) ergänzen — fertig. Kein Build-Schritt,
kein Deploy-Sonderfall: `deploy.cmd content` synct `data/` ohnehin komplett.
Prompt-Vorlage: [image-prompts/AVATARS.md](image-prompts/AVATARS.md).

## 8. Bildantworten (Vorlesemodus und Zuordnung)

Für Kinder, die noch nicht lesen, zeigt jedes `multiple_choice`-Event ein Bild
über jeder Antwort. Ohne diese Bilder rät das Kind.

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.png` mit Alpha-Kanal |
| Seitenverhältnis | quadratisch, **Ausgabegröße** mind. 512 × 512 px |
| Dateiname | `antwort_<slug>.png`, Slug in `snake_case` ohne Umlaute |
| Inhalt | ein einzelnes, eindeutig erkennbares Motiv, kein Text im Bild |

Dieselben Bilder benutzt die Zuordnungs-Aufgabe (`word_match`, Schema 5.6) —
dort allerdings als die eigentliche Aufgabe. **Ein Motiv für eine
Zuordnungs-Aufgabe darf das gesuchte Wort nicht zeigen**: kein Schriftzug,
kein Etikett, kein Buchstabe im Bild. Sonst löst sich die Aufgabe von
selbst, und das Kind hat kein einziges Wort gelesen.

Der Dateiname steht als `image` in der Event-Datei und wird **nicht** aus dem Antworttext berechnet — sonst bricht jede Textkorrektur das Bild.

**Gemeinsames Fragebild** (`question_image`, Rolle `illustration`): freigestellt mit Alpha-Kanal, quadratisch, mind. 768 × 768 px, ohne Text. Eine Vorlage, zu der die Antworten passen sollen, gehört nur hierher und nicht in jedes Antwortbild; Lücke und passendes Stück haben dieselben Maße.

**512 × 512 ist die Ausgabegröße, nicht die Generierungsgröße.** Sie liegt
unter dem Minimum aller eingesetzten Bildmodelle — erzeugt wird in 1024 × 1024
und anschließend verkleinert, siehe
[image-prompts/ANSWER_IMAGES.md](image-prompts/ANSWER_IMAGES.md).

Memory (`memory`, Schema 5.11) verwendet dieselben quadratischen Antwortbilder in `first_image` und `second_image`. Motive müssen auf einer kleinen Karte erkennbar bleiben. Für Zahl-Mengen-Paare die Menge klar abzählbar setzen. Dieselbe Bild-ID darf nur innerhalb eines Paars wiederkehren.

Lichterfolge (`light_sequence`, Schema 5.12) kommt ohne Bilder aus. Wer Signale bebildert, nimmt quadratische Bilder mit transparentem Hintergrund und einem einzigen klaren Motiv: Es steht freigestellt ohne Farbfläche vor dem Szenenbild, leuchtet entlang seiner Kontur in der Signalfarbe und muss sich auch klein von den anderen unterscheiden.

## 9. Lernstufen-Bilder

Ein Bild je Lernstufe auf der Stufenauswahl. **Optional** — eine Welt ohne
diese Bilder zeigt vollständige Karten, nur ohne Motiv
([ADR-018](../../docs/decisions/018-lernstufen-bilder-im-content.md)).

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.png` mit Alpha-Kanal (echte Transparenz) |
| Seitenverhältnis | Hochformat 2:3, **Ausgabegröße 512 × 768 px** |
| Dateiname | frei wählbar, steht als `image` in `difficulty_levels[]`; Konvention `stufe_<level_id>.png` |
| Inhalt | eine einzelne freigestellte Figur oder ein einzelnes Motiv, das die Stufe verkörpert — kein Text im Bild |
| Stil | `art_style` der Welt, wörtlich wie überall |

**Das Bild trägt die Schwierigkeit nicht.** Die Reihenfolge liest das Kind an
den Punkten und am Beschreibungssatz ab — das Bild macht die Wahl schöner, nicht
verständlicher. Ein Motiv, das nur mit Fandom-Wissen als „schwer" erkennbar ist,
ist deshalb kein Fehler.

**512 × 768 ist die Ausgabegröße, nicht die Generierungsgröße.** Erzeugt wird in
Sprite-Größe (1024 × 1536) und anschließend freigestellt und verkleinert —
dieselbe Kette wie bei den Sprites, siehe
[image-prompts/GENERATING.md](image-prompts/GENERATING.md).

## 10. Spielgegenstände (props/)

Gegenstände, die ein Franchise-Spiel braucht — der Pokéball ist der erste ([`pokemon_catch`](JSON_SCHEMA_REFERENCE.md), 21.08.2026), später z. B. Netz oder Lasso für andere Franchises.

| Eigenschaft | Vorgabe |
|---|---|
| Format | `.png` mit Alpha-Kanal (echte Transparenz) |
| Seitenverhältnis | quadratisch, **Ausgabegröße 512 × 512 px** |
| Dateiname | frei wählbar, steht im jeweiligen Eventtyp-Feld (bei `pokemon_catch`: `ball` / `ball_blink`) |
| Inhalt | ein einzelner, freigestellter Gegenstand — kein Text im Bild |
| Stil | `art_style` der Welt, wörtlich wie überall |

**Zustandspaare (z. B. blinkende Taste) sind zwei Dateien, kein CSS-Trick.**
Ein Leuchtpunkt aus CSS müsste die Position in Pixeln kennen und säße nach
jeder Bildänderung daneben. Das zweite Bild entsteht mit dem ersten als
Ankerbild (Anleitung: [image-prompts/GENERATING.md](image-prompts/GENERATING.md)),
damit beide deckungsgleich sind — nur der Zustand unterscheidet sich.

**512 × 512 ist die Ausgabegröße, nicht die Generierungsgröße** — dieselbe
Kette wie bei Bildantworten: freistellen, dann einpassen, nicht beschneiden.

---

## 11. Klettern (`platformer`)

Jedes Bild ist freiwillig. Was fehlt, zeichnet das Spiel als einfache Form in den Farben der Welt. Am meisten bewirken ein Standbild der Figur, die Fassaden und eine Ebene. Die Felder stehen in der [Schema-Referenz, Abschnitt 5.10](JSON_SCHEMA_REFERENCE.md#510-platformer-ab-v2).

| Bild in `look` | Rolle | Datei | Vorgabe |
|---|---|---|---|
| `hero.idle`, `hero.run`, `hero.jump` | `sprite` | 512 × 512 PNG, freigestellt | Von der Seite, Blick nach rechts, Füße am unteren Rand. In allen Bildern gleich groß und auf derselben Fußlinie. `run` hat 2 bis 8 Bilder |
| `companion` | `sprite` | 512 × 512 PNG, freigestellt | Kleine Figur, Blick nach rechts, muss 40 Pixel hoch noch lesbar sein |
| `segments[].facade` | `prop` | Bis 1024 breit, PNG oder WebP, freigestellt | Gerade von vorn, Unterkante ist der Boden, oben eine waagerechte Dachkante |
| `layers` | `background` | 1920 × 1080 WebP | 1 bis 3 Bilder, das hinterste zuerst, seitlich nahtlos. Alle vor dem hintersten oben freigestellt |
| `tiles` | `prop` | 256 × 256 PNG, freigestellt | Ein einzelner Gegenstand, füllt das Bild |

**So setzt das Spiel die Bilder ein:**

- **Fassade:** Ihre oberste sichtbare Bildzeile liegt auf der höchsten Kachel des Abschnitts, dort läuft die Figur. Giebel, Schornstein oder Fahnenstange darüber ließen sie schweben. Das Bild füllt Breite und Höhe des Abschnitts unverzerrt, Überstand fällt seitlich und unten weg. Seitenverhältnis deshalb grob nach Spalten zu Zeilen wählen, Wichtiges in die obere Mitte.
- **Figur:** Leerer Rand ums Bild schadet nicht, der Umriss wird erkannt. Maßstab und Fußlinie gibt das Standbild für alle anderen Bilder vor. Ohne `run` wippt das Standbild, ohne `jump` streckt es sich. Das ist ein vollwertiger Weg. Laufbilder einzeln vom Bildmodell zuckten, sie kommen besser aus einem 3D-Modell. Rutschen die Füße, passt die Schrittlänge nicht zum Bild: `hero.stride` ist der Weg je Durchgang in Kacheln, die Figur ist 1,85 Kacheln hoch. Ein langer Schritt (etwa 2.8) läuft ruhiger als der übliche von 1.7.
- **Ebenen:** Sie wandern mit 20, 45 und 70 Prozent der Kamera und wiederholen sich gespiegelt. Deshalb keine Schrift und nichts, was nur in eine Richtung stimmt.
- **Farbe:** Mit `segments` beginnt die Welt grau und wird entlang der gesammelten Fäden bunt. Alle Bilder in voller Farbe liefern, das Grau rechnet das Spiel.

**Prompts.** `{ART_STYLE}` ist der Stilsatz der Welt, wörtlich. Figuren und Begleiter entstehen nach [SPRITES.md](image-prompts/SPRITES.md), hier mit dieser Haltung:

```
A full-body character illustration of {CHARACTER_NAME}, {CHARACTER_DESCRIPTION},
seen in strict side view facing right, standing upright with both feet flat on
the same ground line and arms relaxed at the sides. {ART_STYLE}. The entire
figure fits inside the square frame, soles close to the bottom edge. Even, soft
light without cast shadows. The character stands alone against a completely
flat, uniform {BACKDROP_COLOUR} backdrop with crisp clean edges around the
silhouette.
```

Für das Sprungbild das Standbild als Referenz anhängen und nur die Haltung ändern: `the same character at the same scale in mid-jump, knees drawn up, arms swinging forward`.

```
The front of {BUILDING_DESCRIPTION}, seen perfectly straight on without any
perspective, walls vertical and edges parallel to the frame. The roof ends in
one straight horizontal ridge across the full width, nothing rises above it.
The building fills the frame from side to side and stands flat on the bottom
edge. {ART_STYLE}. Even, soft light from the front. It stands alone against a
completely flat, uniform {BACKDROP_COLOUR} backdrop. All signs are blank,
unlettered surfaces.
```

```
{SCENERY} as a wide, distant backdrop for a side-scrolling game, seen at eye
level, spread evenly across the full width with no single centrepiece. The left
and right edges end in similar shapes at the same height. {ART_STYLE}. Muted
contrast and soft haze so that figures in front stay clearly readable. All sign
boards are blank, unlettered surfaces.
```

```
A single {ITEM_DESCRIPTION}, centred and filling the square frame, seen straight
on, with a simple bold shape that stays readable at thumbnail size. {ART_STYLE}.
It stands alone against a completely flat, uniform {BACKDROP_COLOUR} backdrop
with crisp clean edges.
```

---

## 12. Musik und Geräusche

Die Felder stehen in der [Schema-Referenz](JSON_SCHEMA_REFERENCE.md#musik-und-geräusche). Beides ist freiwillig: Ohne Musik bleibt eine Welt still, ohne Geräusche klingen nur vier kurze Ersatztöne.

| Medium | Rolle | Vorgabe |
|---|---|---|
| `music_asset_id` an Welt, Gebiet, Mission und Stadt | `music` | MP3, 60 bis 180 Sekunden, nahtlose Schleife, 128 kbit/s, −18 LUFS. Ruhig genug, dass eine gesprochene Zeile darüber verständlich bleibt, ohne Gesang |
| `world.sounds` | `sfx` | MP3, höchstens 2 Sekunden, ohne Stille am Anfang, −18 LUFS. `tap`, `jump`, `land` und `collect` sehr kurz und unaufdringlich, sie fallen oft |

**Erzeugen** lokal nach dem Skill [`audio-erzeugen`](../../.claude/skills/audio-erzeugen/SKILL.md): Musik mit ACE-Step 1.5 (`[instrumental]`, `no vocals`, 60 bis 180 Sekunden), Geräusche mit Stable Audio 3. Sascha hört jede Probe vor dem Einbau.

**Schleife und Pegel**: Bei gewünschter Dauer 60 s möglichst 78 s erzeugen, damit das häufige ACE-Outro außerhalb der Schleife liegt. Nur die ersten 63 s verwenden; bei mehr als 2,5 s Stille in diesem Ausschnitt ist eine Hörprüfung/Korrektur nötig, kein blindes Neurendern. Linearer Crossfade statt Equal-Power-Anhebung für korrelierte Audiosignale:

```
ffmpeg -i roh.flac -i roh.flac -filter_complex "[0:a]atrim=start=3:end=63,asetpts=PTS-STARTPTS[body];[1:a]atrim=start=0:end=3,asetpts=PTS-STARTPTS[head];[body][head]acrossfade=d=3:c1=tri:c2=tri,loudnorm=I=-18:TP=-1.5:LRA=11" -ar 44100 -b:a 128k musik.mp3
ffmpeg -i roh.mp3 -af "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-18:TP=-1.5:LRA=11" -ar 44100 -b:a 128k geraeusch.mp3
```

Die Schleife danach am Übergang anhören. Für andere Ziellängen den 63-s-Ausschnitt durch Ziellänge plus 3 s ersetzen. Den Übergang wiederholt abhören, Lautheit und True Peak prüfen.

---

## Naming-Konventionen — Zusammenfassung

- Alles `snake_case`, keine Leerzeichen, keine Umlaute, keine Großbuchstaben
- IDs (`theme_id`, `episode_id`, `character_id`, `event_id`) sind
  dateinamenkompatibel und werden 1:1 als Dateiname oder Ordnername verwendet
- Keine Versionsnummern im Dateinamen — Versionierung übernimmt Git

### Interaktive Medien (V2)

Wimmelbilder mit separat animierten Objekten als **leere Szene hinter dem beweglichen Objekt** erzeugen.
Das stehende Objekt und alle Aktionsframes als transparente Sprites mit identischem Anker,
Maßstab und Rahmen liefern. Die Hitfläche in normalisierten Bildkoordinaten liegt auf dem
tatsächlichen Objekt; wenn es davonläuft, nach der Animation `hide_after` nutzen.
Geräusche als sfx, Sprechertext als voice. Für Klangflächen ein Instrumentbild als
background ohne aufgedruckte UI-Texte; einzelne Pads als answer bzw. mit Signalform,
Sample als sfx. Keine fremden Musikaufnahmen oder erkennbaren Melodien.
Bilderbücher mit vollständigen Illustrationen (illustration), optionalem Cover (cover),
getrennten Ebenen (sprite), Sprachabschnitten (voice) und optionalem Rascheln (sfx).
Den Text nicht ins Bild rendern, ein kontrastreiches Overlay kommt aus der Engine.
