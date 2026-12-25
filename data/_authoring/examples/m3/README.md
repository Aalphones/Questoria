# M3-Beispielwelten: Signalhafen, Wolkengarten und ein Beitrag

Zwei vollständige Basiswelten und ein fremder Beitrag, ausschließlich über die MCP-Werkzeuge gebaut. Kein Programmcode kennt eine der beiden Welten, ihre Figuren oder Aufgaben: Raster, Gebäude, Kosten, Raten, Missionen, Vergaben und Freischaltungen stehen allein in diesen Dateien. Die Missionstypen stammen aus den [drei Referenzmissionen](../../schemas/v2/referenzmissionen.json), die unverändert bleiben und für sich reproduzierbar sind.

| Datei | Zweck |
|---|---|
| [signalhafen.json](signalhafen.json) | Referenzwelt: Kanon, Karten Hafen und Insel, vier Missionen, Basis 4 × 3, fünf Gebäudetypen, Fortschritt mit Pflichtpfad |
| [signalhafen-beitrag.json](signalhafen-beitrag.json) | Positiver Beitrag: neues Gebiet „Echobucht“ und die Anschlussmission „Das Echo“ nach „Die Heimkehr“ |
| [signalhafen-beitrag-negativ.json](signalhafen-beitrag-negativ.json) | Negativer Beitrag: Bauplan hinter dem Tor, das von ihm abhängt. Muss abgelehnt werden |
| [wolkengarten.json](wolkengarten.json) | Zweite, unabhängige Welt mit eigener Bildsprache und eigenen IDs, Basis 3 × 3, zwei Karten |
| [wolkengarten-folgerelease.json](wolkengarten-folgerelease.json) | Folgerelease, der Gebäudebild, Belohnungsbild und Medaillengrafik ersetzt, ohne neuen Build |
| [medien.json](medien.json) | Herkunft, Lizenz, Stilsatz, Prompt und Startwert jedes Mediums |

Jede Datei hat `operations` (die `apply_changes`-Operationen), `media` (Dateiname → Rolle der Medien, die vorher hochzuladen sind) und `expected` (erwartete Salden und Ergebnisse). Zeichenketten, die genau einem Dateinamen aus `media` entsprechen, ersetzt der Aufrufer durch die Asset-ID des hochgeladenen Mediums. Beitrag und Folgerelease verweisen mit `<id:name>` auf Objekt-IDs der Welt (die `local_ids`, die `apply_changes` für `@name` liefert), und `base_media` nennt Medien des Basisreleases, die sie wiederverwenden.

## Eine Welt aus diesen Eingaben bauen

1. `get_identity` und `get_capabilities` lesen. Erforderlich sind `content:read`, `draft:write`, `assets:write`, `release:submit` und `release:publish`.
2. `begin_draft` mit einem Zweck. Die Antwort nennt `draft_id`, `world_id` und Revision 0.
3. Jedes Medium aus `media` mit `prepare_asset_upload` (Rolle, MIME, Größe, SHA-256) und `finalize_asset_upload` hochladen. Bis 256 KB geht der Inhalt als `content_base64`, größere Dateien per PUT auf die zurückgegebene Adresse. `metadata` trägt `origin` und `license: "own"`, die Werte stehen in [medien.json](medien.json). Medien lassen sich auch über `request_asset_generation` beauftragen, die Prompts dafür stehen dort ebenfalls.
4. `operations` mit den ersetzten Asset-IDs per `apply_changes` und der zuletzt bestätigten Revision senden. Die Antwort liefert die `local_ids` der Aliase.
5. `validate_draft` mit `level: "full"`. Erwartet sind null Blocker und genau die Warnung `path_wait` (der Pflichtpfad wartet 2 Minuten bei Signalhafen, 1 Minute beim Wolkengarten).
6. `submit_for_review` mit dem Prüfhash, dann `publish_release`. Die Welt bleibt privat, bis der Eigentümer sie teilt.

`art_style` steht im Weltobjekt und damit vor jedem Bild. Er wurde unverändert vor jeden Bildprompt gesetzt:

- Signalhafen: *Hand-painted gouache harbor scenery with deep teal water, warm lantern glow and chunky, readable shapes.*
- Wolkengarten: *Soft watercolor sky garden with pastel clouds, floating islands and gentle rounded forms.*

## Signalhafen: Pflichtpfad und Salden

Start: nur die Hafenzentrale Stufe 1 bei (0,0) auf 4 × 3 Feldern, Holz, Stein und Glas je 0, Lager je 20. Jedes Gebäude belegt ein Feld und darf höchstens einmal stehen.

| Schritt | Wirkung | Holz | Stein | Glas |
|---|---|---|---|---|
| M1 „Der Sturm“ (erstmals) | Bauplan Glaswerkstatt, +6 Holz | 6 | 0 | 0 |
| Glaswerkstatt bei (1,0) bauen | −4 Holz | 2 | 0 | 0 |
| M2 „Der Kai“ (verlangt M1 und Werkstatt, erstmals) | +4 Stein | 2 | 4 | 0 |
| zwei Minuten warten, Werkstatt einsammeln | +2 Glas (1 je Minute) | 2 | 4 | 2 |
| Zentrale Stufe 2 | −2 Holz, −4 Stein, −2 Glas | 0 | 0 | 0 |
| M3 „Das Leuchtfeuer“ (verlangt M2, Insel verlangt M2 und Zentrale 2) | Medaille mit Bild und Ton | 0 | 0 | 0 |
| M4 „Die Heimkehr“ (verlangt M3) | Kompass | 0 | 0 | 0 |

M3 zeigt außerdem die Belohnungen einer Mission: Die Medaille ist als Sammelziel angekündigt, Mira und Tobi freuen sich beim Ergebnis, und danach steht auf der Inselkarte ein Fass mit einer kleinen versteckten Szene. Nichts davon ändert die Salden. Das Beispiel für Knopfsterne, Rekordjubel und Erfolge steht unter `rewards` bei `mission` in [mechanics.json](../../schemas/v2/mechanics.json).

Wiederholungen: M1 +3 Holz, M2 +2 Stein, M3 und M4 je +1 Holz. Medaille und Kompass kommen nicht erneut. Optionale Käufe vor der Zentrale gleichen die Wiederholungen aus, Holz aus M1 und M3 und Stein aus M2 sind jederzeit erneut zu holen.

| Gebäude | Kosten | Wirkung | Bauplan |
|---|---|---|---|
| Glaswerkstatt | 4 Holz | 1 Glas je Minute. Stufe 2 für 2 Holz: 1 Glas alle 30 Sekunden | ja |
| Lagerschuppen | 2 Holz | alle Lagergrenzen +5 | nein |
| Steinbruch | 2 Holz | 1 Stein je Minute | nein |
| Sägewerk | 2 Stein | 1 Holz je Minute | nein |

## Wolkengarten: Pfad und Salden

Start: Startpavillon Stufe 1 bei (1,1) auf 3 × 3 Feldern, Saatgut und Wasser je 0, Lager je 10.

| Schritt | Wirkung | Saatgut | Wasser |
|---|---|---|---|
| „Die erste Blüte“ (erstmals) | Plan der Quelle, +3 Saatgut | 3 | 0 |
| Quelle bei (0,1) bauen | −2 Saatgut | 1 | 0 |
| eine Minute warten, einsammeln | +1 Wasser | 1 | 1 |
| Pavillon Stufe 2 | −1 Saatgut, −1 Wasser. Zweite Karte „Dach“ öffnet | 0 | 0 |
| „Der Blütenregen“ (verlangt Pavillon 2) | Blütenmedaille mit Bild | 0 | 0 |

Wiederholung der ersten Blüte: +1 Saatgut. Der Blütenregen vergibt nur beim ersten Abschluss.

Der Folgerelease aus [wolkengarten-folgerelease.json](wolkengarten-folgerelease.json) ersetzt per `apply_changes` das Gebäudebild der Quelle, das Belohnungsbild und die Medaillengrafik. `get_draft_diff` meldet genau diese drei Objekte als geändert. Preise, Raten und Raster bleiben, deshalb besteht `keepsEconomy` und bestehende Profile wechseln beim nächsten Besuch. Es gibt keinen Frontend-Build und kein Backend-Deploy.

## Der Beitrag zu Signalhafen

Der Eigentümer erlaubt Beiträge für `mission`, `area`, `arc_overview`, `reward`, `progression`, `story_fact` und `blueprint` (`set_contribution_policy`, `expected_policy_revision` aus `get_world_access`) und gibt dem beitragenden Konto mit `share_world` das Spielrecht. Danach:

1. `begin_contribution(world_id, base_release, purpose)` auf dem aktiven Release.
2. Eigene Medien hochladen, Operationen aus der Beitragsdatei mit `apply_changes` schreiben, `validate_draft` mit `full`.
3. `submit_contribution` mit Prüfhash, Zusammenfassung, `story_impact` und `asset_rights` (`license: "own"`, `grants_world_use: true` je neues Medium).
4. Der Eigentümer liest `get_contribution`, öffnet `preview_draft(contribution_id, revision)` samt `get_preview_report`, entscheidet mit `review_contribution` (`approve`) und übernimmt per `merge_contribution`. Danach laufen `validate_draft`, `submit_for_review` und `publish_release` für den Folgerelease.

**Negativfall.** [signalhafen-beitrag-negativ.json](signalhafen-beitrag-negativ.json) legt einen eigenen Bauplan für den Steinbruch an, vergibt ihn aber erst in einer Mission, die auf diesen Bauplan wartet. Die Vollprüfung blockiert mit `prerequisite_cycle` („Mission → Bauplan → Mission. Bauplan früher vergeben, etwa in `base.starting_blueprint_ids` oder in einer Mission ohne diese Voraussetzung.“), `submit_contribution` antwortet `validation_failed`. Der Beitrag erreicht den Eigentümer nicht.

**Positivfall.** Das Gebiet „Echobucht“ öffnet nach M4, die Mission „Das Echo“ gibt einmalig 2 Glas samt Belohnungsbild und danach 1 Holz. Preise, Produktion und Raster ändern sich nicht. Profile, die M1 bis M4 im ersten Release abgeschlossen haben, wechseln auf den Folgerelease, finden „Das Echo“ offen und bekommen Medaille und Kompass nicht noch einmal.

Zwei Eigenheiten, die der Beitrag beachten muss:

- Ein Gebiet, das im Weltobjekt eingebettet steht (Hafen und Insel), lässt sich als Beitragender nicht ersetzen (`not_found`). Ein neues Gebiet legt der Beitrag mit `upsert_area` unter einem Alias und einer eigenen ID an. Die Etappenkarte (`arc_overview`) steht deshalb schon im ersten Release zusätzlich als eigenes Objekt (`upsert_content` mit `kind: "arc_overview"`), damit der Beitrag sie um die Echobucht erweitern kann. Wer eine Welt für Beiträge öffnet, legt sie genauso an.
- Der Beitragende braucht vor `begin_contribution` das Spielrecht (`share_world`), sonst antwortet das System mit `not_found`.

## Berichte je Revision

Alle Läufe mit den Medien aus [medien.json](medien.json). Jeder Entwurf war nach `apply_changes` in Revision 1. Die Hashes ändern sich je Lauf, weil Objekt-IDs zufällig vergeben werden, Blocker, Schritte und Warnungen nicht.

| Entwurf | Revision | Blocker | Warnungen | Schritte der Vollprüfung |
|---|---|---|---|---|
| Signalhafen, erster Release | 1 | 0 | `path_wait` (2 min) | schema, references, progression, required_path, media: bestanden |
| Wolkengarten, erster Release | 1 | 0 | `path_wait` (1 min) | dieselben fünf: bestanden |
| Beitrag, negativ | 1 | 1 (`prerequisite_cycle`) | – | Einreichung abgelehnt (`validation_failed`) |
| Beitrag, positiv | 1 | 0 | `path_wait` | eingereicht, vom Eigentümer geprüft und übernommen |
| Signalhafen, übernommener Beitrag | 1 | 0 | `path_wait` | als Folgerelease aktiv, der erste Release ist inaktiv |
| Wolkengarten, Folgerelease | 1 | 0 | `path_wait` | `get_draft_diff`: geändert sind Gebäude, Medaille und Belohnung |

`path_wait` ist ein Hinweis, kein Fehler: Der Pflichtpfad wartet, bis die Werkstatt oder die Quelle etwas erzeugt hat. Jeder Bericht trägt zusätzlich `minimum_engine_version: 2`, die Prüfsumme (`asset_hashes`) jedes Mediums und `preview_ref` auf die geprüfte Revision. Der Vorschaubericht des Eigentümers zum Beitrag nennt dieselbe Revision, null Blocker, `stale: false` und die Vorschau mit Ablaufzeit eine Stunde.

## Nachweis mit den Regeln des Browsers

`tools/m3/run.sh` spielt den ganzen Ablauf gegen die Wegwerf-Datenbank (`tools/testdb/testdb.ps1`, nie gegen `backend/.env`). Der Lauf baut beide Welten, veröffentlicht sie, führt den Beitrag samt Negativfall und den Folgerelease durch und spielt danach beide Welten mit denselben Regeln wie der Browser (`catalog.rules.ts`, `world-actions.ts`) durch. Ergebnis der Probe:

- Signalhafen, Pflichtpfad: Holz 6, Werkstatt −4, Stein 4, nach 2 Minuten Glas 2, Zentrale 2 auf 0/0/0, Insel offen, Medaille, Kompass.
- Wiederholungen: +3 Holz, +2 Stein, +1 Holz, +1 Holz. Medaille und Kompass bleiben bei je 1.
- Lagerschuppen hebt die Grenze über 20 (Holz steigt bis 24, ein Platz bleibt als Puffer des Sägewerks reserviert), jedes Gebäude lässt sich nur einmal bauen, Steinbruch und Sägewerk liefern 1 je Minute, Werkstatt Stufe 2 liefert 2 Glas in 60 Sekunden.
- Zweites Profil: startet unabhängig mit eigener Zentrale und leerem Bestand, die Werkstatt bleibt ihm bis zu M1 gesperrt.
- Folgerelease: ein Profil nach M4 wechselt auf den Folgerelease (`keepsEconomy`), „Das Echo“ und die Echobucht stehen offen, Medaille und Kompass kommen nicht erneut, M1 vergibt nur noch die Wiederholung.
- Wolkengarten: Saatgut 3 → 1, Wasser 1, Pavillon 2 öffnet die zweite Karte, die Medaille ist da. Im Folgerelease bleiben Bestand und Medaille, nur das Quellenbild ist ein anderes.

Die Probe zählt 41 bestandene Prüfungen. Sie läuft in Node, eine Browser-Abnahme steht aus (Phase 16 des Plans). Die drei Referenzmissionen bauen unverändert und getrennt davon: `php tools/m3/build.php data/_authoring/schemas/v2/referenzmissionen.json <medienordner> <benutzer>` ergibt 0 Blocker und nur den dokumentierten Hinweis `limited_coverage`.

## Medien

Alle Bilder entstanden lokal mit Krea 2 Turbo in ComfyUI. Der Stilsatz der Welt steht wörtlich am Anfang jedes Prompts, Seed und Prompt je Datei stehen in [medien.json](medien.json). Freigestellt wurden Figuren, Icons und Gebäude mit `image-tools/cutout.py`, die Maße folgen [ASSET_REQUIREMENTS.md](../../ASSET_REQUIREMENTS.md): Icons 128 × 128, Gebäude 512 × 512, Hintergründe 1920 × 1080, Karten 1024 × 1024. Die Dateien liegen lokal unter `data/themes/m3-beispiele/` und gehören nicht in Git. Die Gebäude-Icons entstehen aus den Gebäudebildern der ersten Stufe. Der gesprochene Satz `sh_lob.wav` stammt aus der lokalen Windows-Sprachausgabe (Stimme „Microsoft Hedda Desktop“), nicht aus Orpheus.

Beim Nachbauen ohne eigene Bilder genügen die neutralen Platzhalter von `tools/m3/placeholders.php`. Die Vollprüfung, die Freischaltungen und die Salden hängen nicht am Bildinhalt.
