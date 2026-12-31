# Content-Authoring-Toolkit

Dieses Verzeichnis enthält die Schemata und Vorlagen für die Autorenwerkzeuge unter `https://questoria.info/mcp`. [Client verbinden und Rechte wählen](CLIENTS.md).

## Basiswelt lokal anlegen

Zuerst `get_capabilities(category: "schemas")` lesen. Nur wenn Version 2 angeboten wird, eine neue Welt mit `schema_version: 2` anlegen. Die [verbundenen Beispiele](schemas/README.md) zeigen die Reihenfolge und die Medienrollen. Bei bestehenden Welten die Version aus `get_world` verwenden. Der [Feldvertrag](JSON_SCHEMA_REFERENCE.md#basiswelt-v2) erklärt Ziele, Pakete und die Prüfung. Produktionsfreigabe und lokale Vorschau sind getrennt.

### Runden und Aufdecken

Das V2-Missionsbeispiel `probe` in [content.schema.json](schemas/v2/content.schema.json) zeigt zwei Runden mit dem Pool `signale`. `rounds` legt Anfang, Ende und Anzahl fest. Für Freispiel `count` auf `"free"` stellen. Mit `generate.config.presentation` die Ziehung zeigen und mit `reveal` ein bereits bestimmtes Ergebnis aufdecken. [Feldvertrag und Bedienung](JSON_SCHEMA_REFERENCE.md#runden-und-aufdecken-v2).

### Gemeinsame Daten für mehrere Missionen

Begriffe, Zahlen oder Teile, die mehrere Missionen brauchen, in Version 2 als `data_pool` mit `upsert_content` anlegen und in jeder Mission unter `data_pool_ids` nennen. Die Element-IDs bleiben bei Änderungen gleich. `get_schema("data_pool", 2)` liefert Beispiele, der [Feldvertrag](JSON_SCHEMA_REFERENCE.md#datenpools-und-dynamische-felder) Grenzen, Verweise und die Meldungen der Vollprüfung.

In Version 2 mit `generate` aus den genannten Pools ziehen und mit `compose` kombinieren. `get_schema("mission", 2)` zeigt Auswahl, alle Operationen und dynamische Aufgaben im zweiten Beispiel. Ergebnisse nur bei Bedarf deklarieren.

### Alles ist hörbar

Eine Welt ab Schema v2 kann mit `spoken_everything: true` auf gesprochene Bedienung umgestellt werden. Dann braucht jeder sichtbare Text eine Aufnahme der Rolle `voice`: Dialogzeilen, Fragen, Antworten, Wortkarten, Sortier-Gegenstände und -Körbe sowie beide Rückmeldungen (`feedback_correct_audio_path`, `feedback_wrong_audio_path`). Die Vollprüfung meldet jede fehlende Aufnahme als Blocker `missing_voice` mit Pfad. Bestehende Welten lassen das Feld weg.

### Eine Mechanik nachschlagen und prüfen

`get_capabilities` nennt die spielbaren Eventtypen mit Kurzbeschreibung, die Versionen und alle Grenzen. `get_schema(type, 2)` liefert zu jedem Eventtyp sowie zu `data_pool` und `mission` unter `mechanic` die Felder mit Pflicht, Standardwert und Wertebereich, die bindbaren Stellen, die Ausgaben, das Zusammenspiel und je ein kleines und ein größeres Beispiel (bei `reward` und `reveal` zusätzlich `choice` und `layered`). `generate`, `compose` und `reveal` sind dort ebenfalls abrufbar, obwohl es sie nur als Schritt einer Mission gibt.

1. `operations` eines Beispiels übernehmen. `erste_runde`, `dock`, `start`, `kompass` und die Mediennamen durch IDs der eigenen Welt ersetzen. Aliase mit `@` bleiben.
2. Mit `apply_changes` schreiben. Pool und Mission dürfen im selben Aufruf stehen.
3. `validate_draft` mit `level: "full"` aufrufen. Jeder Blocker nennt Code, Pfad und Abhilfe, bei gezogenen Werten auch Runde und Ziehung. Der Hinweis `limited_coverage` bedeutet, dass nur eine Stichprobe geprüft wurde.
4. Mit `get_draft_diff` offene Verweise ansehen, danach die Vorschau spielen. Sie verändert weder Spielstand noch Erfolge.

### Drei Referenzmissionen

[referenzmissionen.json](schemas/v2/referenzmissionen.json) legt die Welt „Werkstatt der Zeichen“ mit drei Missionen an, ohne Basis und ohne eigenen Code. Alles darin folgt den Mechanikbeschreibungen von `get_schema(type, 2)`. Ablauf: Entwurf mit `begin_draft` beginnen, die Mediennamen unter `media` durch Asset-IDs der eigenen Welt mit der angegebenen Rolle ersetzen, `operations` mit `apply_changes` schreiben, mit `validate_draft` und `level: "full"` prüfen und die Vorschau spielen. Die Aliase `@namen`, `@schatz` und `@labor` verbinden Knoten der Karte und Missionen, `@silben`, `@zahlen` und `@farben` die Pools. Wer Regeln oder Darstellung ändern will, ändert nur diese Datei: Pool, Anzahl der Ziehungen, Rundenzahl, Schrift, Größe, Farben und Auslöser sind Felder im Content.

| | Fantasienamen lesen | Rechenschatz | Farbenlabor |
|---|---|---|---|
| Datenquelle | Pool `silben` mit 15 Silben (MA bis FU) | Pool `zahlen` mit 1 bis 9 | Pool `farben` mit Rot, Gelb, Blau und dem Feld `metadata.name` |
| Auswahl | `generate`, `random`, 3 Silben ohne Wiederholung. Zweisilbige Namen: `count`, `items` der Darstellung und `min_items` der Ausgabe auf 2 | `generate`, `random`, 2 Zahlen mit `replacement: true` | `generate`, `random`, 2 verschiedene Farben, Feld `metadata` |
| Kombination | `concatenate` zum Namen | `template` für die Frage, `sum` für die Lösung, getrennt erzeugt | `lookup` (`multiset`) für Orange, Grün, Violett und ein zweiter `lookup` für den Antwortplatz, `join` für das Rezept |
| Darstellung | `presentation` am `generate`: Silben nebeneinander, `palette: alternate`, `font: heading`, `size: large`, Knopf „Laut gelesen“. Danach `reveal` mit `automatic`, Figur und Name | Nur die Frage. `reveal` mit `successful_interaction` zeigt „Schatz gefunden“ mit Bild | `reveal` mit `successful_interaction` zeigt „Rot + Gelb = Orange“ |
| Interaktion | Selbstbestätigung, keine Wertung | `text_input`, `accepted_answers` aus der Lösung | `multiple_choice` mit den Optionen Orange, Grün, Violett und `correct_index` aus dem zweiten `lookup` |
| Runden | 3 | genau 5 | 3 |
| Vergabe | bewusst keine | bewusst keine | statisches `reward` mit der Karte `laborkarte` nach den Runden |

Der Aufdeck-Zeitpunkt der Namen ist eine Wahl im Content: `automatic` deckt nach „Laut gelesen“ sofort auf, `confirmation` mit `covered` verlangt eine zweite Bestätigung. Fantasienamen und Rechenschatz vergeben nichts, weil sie weder Karte noch Paket in `first_clear_reward_ids` nennen. Das Farbenlabor vergibt die Karte beim Abschluss einmal je Profil, bei Wiederholung nicht erneut. Dynamische Vergaben (`reward` mit `reward_id` oder `choice`, je Runde oder einmal nach dem Abschluss) und Bildstapel (`reveal` mit `layout: "layered_image"`) stehen in den Beispielen `choice` und `layered` von `get_schema("reward", 2)` und `get_schema("reveal", 2)`.

Die Vollprüfung bleibt für Fantasienamen bei `limited_coverage`. Aus 15 Silben ergeben sich 2730 Dreiergruppen je Runde, geprüft wird eine Stichprobe. Dass jede Gruppe spielbar ist, erzwingt zusätzlich die Laufzeit. Wer das Hinweiszeichen loswerden will, verkleinert den Pool oder die Anzahl.

Das Spiel mischt die Antworten von `multiple_choice` je Lauf. `options` und `correct_index` zählen in der angegebenen Reihenfolge, die Bildschirmreihenfolge weicht davon ab und bleibt innerhalb desselben Laufs gleich.

Karten aus einem Schritt landen erst nach erfolgreichem Abschluss in der Sammlung, je Profil einmal. Ein neuer Release setzt den Erstabschluss nicht zurück. [Grenzen des Nachweises](../../docs/decisions/039-durchrechnung-und-vergabestellen.md#grenzen-des-nachweises).

### Basiswelt und Erreichbarkeit

Eine Welt mit `base_id` braucht in `progression` eine Bedingung für jedes Gebiet und jede Mission und einen `required_path`, der vom Start aus alle Gebiete und Missionen erreicht und die Zentrale voll ausbaut. `validate_draft` mit `full` spielt ihn mit den Regeln des Browsers durch und meldet den ersten Schritt, der nicht aufgeht, mit Abhilfe. Typische Ursachen sind ein Kreis aus Bedingungen, ein Bauplan, den erst das Gebäude selbst vergibt, Kosten über dem Lager oder ein Rohstoff ohne wiederholbare Quelle. Feldvertrag und Codes: [Schema-Referenz](JSON_SCHEMA_REFERENCE.md#basiswelt-v2).

Eine bestehende Welt ohne Basis hebt `upgrade_world` auf v2 und setzt `base_id` und `progression_id`, alle IDs bleiben. Jede schon gespielte Mission braucht in `progression.transitions` eine einmalige Ersatzausstattung, weil bestehende Profile ihren Erstbonus nicht mehr bekommen. [migration.json](schemas/v2/migration.json) zeigt das an der Kompassstation.

Im Spiel gilt: Ein Gebiet öffnet seine Bedingung, eine Mission ihr Gebiet, ihr Kartenvorgänger und ihre Bedingung. Was einmal erreicht war, bleibt offen, auch wenn ein späterer Release die Bedingung verschärft. Gesperrte Orte auf Etappen- und Ortskarte nennen die fehlende Mission oder Gebäudestufe, ein Direktlink auf ein gesperrtes Ziel führt mit „Noch verschlossen. …“ auf die erreichbare Karte. Erledigte und angefangene Missionen bleiben spielbar. Eine v2-Welt mit nur einer Lernstufe überspringt die Stufenwahl.

Ein Profil wechselt erst auf einen neuen aktiven Release (oder nach einem Rückruf auf einen älteren), wenn kein Lauf offen ist, keine Züge auf den Versand warten und nichts, was das Profil gebaut, besitzt oder abgeschlossen hat, seine Bedeutung verliert: Basisraster, Zentrale und Lagergrößen dürfen nur wachsen. Gebaute Gebäude behalten Fläche, Bauplan und für die gebauten Stufen Kosten, Lagerbonus und Rohstoff, ihre Anzahl muss erlaubt bleiben. Vorräte, Gegenstände, Medaillen und Baupläne des Profils und die Pflichtziele abgeschlossener Missionen müssen bleiben. Raten dürfen sich ändern. Die alte Rate gilt bis zum Wechsel, die neue ab dann. Sonst spielt das Profil mit einem Hinweis auf dem bisherigen Release weiter. Ist dieser nicht mehr abrufbar, führt die Welt mit Hinweis zur Galaxie zurück und der Spielstand bleibt unverändert. Übergänge werden beim ersten Besuch des Release mit Basis gebucht, je Mission einmal, und zählen sie als erledigt.

### Die Basis im Spiel

Eine v2-Welt mit `base_id` bringt Land, Bauten und Rohstoffe in die gemeinsame Stadt. „Stadt“ in der Welt und „Meine Stadt“ in der Galaxie führen auf dieselbe Karte. Gebäude werden aus den Rohstoffen ihrer Herkunftswelt bezahlt. Straßen und Viertel gehören der Welt des Baugrunds. Raster, Gelände, Gebäude, Kosten und Erträge kommen aus dem Content.

- **Beispiel-Sprites:** Jede Gebäudestufe kann ein freigestelltes Bild `levels[].sprite_asset_id` (Rolle `sprite`, Ziel 512 × 512) haben, Ressourcen, Gegenstände, Baupläne und Medaillen ein `icon_asset_id` (Rolle `achievement`, Ziel 128 × 128). Ohne Bild zeigt das Spiel Rahmen, Namen und Stufe, bedienbar bleibt alles. Gebäude erscheinen auf dem Raster mit Rahmen und Namensschild, nie nur durch ihre Farbe. Das Belohnungsbild `package.image_asset_id` eines Pakets zeigt das Spiel noch nicht an, auch nicht in der Ergebnisansicht.
- **Tonrollen:** Gesprochenes hat immer die Rolle `voice`. `package.feedback_asset_id` eines Belohnungspakets spielt das Spiel nach dem Abschluss einer Mission, die dieses Paket tatsächlich vergeben hat. Nichts davon läuft, wenn der Spieler „Lesen“ oder Ton aus gewählt hat. Rückmeldungen der Basis (Bau, Ausbau, Einsammeln, Verschieben) sind Text und werden im Vorlesemodus mit der Computerstimme gesprochen. Dafür gibt es keine eigene Aufnahme.
- **Erklärungen im Spiel:** An Produktion, Kosten, Einsammeln, Verschieben, Ausbau, Lager, Sammlung, Reset und den Einstellungen für Vorlesen und Ton steht ein „i“-Knopf, der einen kurzen Text zeigt und vorliest. Texte stammen aus dem Spiel und brauchen keinen Content.
- **Rückmeldungen für Screenreader:** Ergebnis, Lade-, Offline-, Lager-voll-, Leer- und Fehlerzustände stehen in einer Statuszeile (`role="status"`). Fehler melden sich zusätzlich als Warnung (`role="alert"`). Jeder Fehler nennt den Grund, etwa fehlendes Material mit Quelle oder die Stelle, an der ein Gebäude nicht passt.

Mit `validate_draft(detailed: true)` erhältst du zusätzlich zu Revision, Hash, Level, allen Blockern und Warnungen `minimum_engine_version`, `asset_hashes` der Medien, `steps` mit dem Status jedes Prüfschritts und `preview_ref` für genau die geprüfte Revision sowie die Stadtübersicht `city`. Ohne `detailed` bleibt die Antwort kurz, der Hash für die Einreichung bleibt enthalten. Auch `list_content` liefert standardmäßig je Eintrag nur `id`, `kind` und `title`. Mit `detailed: true` kommen vollständige Definitionen und Referenzen; für einen einzelnen Inhalt weiterhin `get_content` verwenden.

### Zwei Basiswelten und ein Beitrag

[examples/m3](examples/m3/README.md) enthält zwei vollständige Basiswelten und einen fremden Beitrag als reproduzierbare MCP-Eingaben: „Signalhafen“ (Raster 4 × 3, vier Missionen, fünf Gebäudetypen, Pflichtpfad mit Salden), „Wolkengarten“ (Raster 3 × 3, eigene Bildsprache, Folgerelease nur mit neuen Medien), einen Beitrag mit Anschlussmission und einen abgelehnten Negativentwurf. Die Dateien nennen Medien samt Herkunft und Lizenz, erwartete Salden und die Berichte der Vollprüfung je Revision. Der Beitrag legt ein neues Gebiet mit `upsert_area` unter einem Alias an, weil eingebettete Gebiete der Welt für Beitragende nicht ersetzbar sind. Wer eine Welt für Beiträge öffnet, legt die Etappenkarte (`arc_overview`) zusätzlich als eigenes Objekt an und teilt die Welt mit `share_world` mit dem beitragenden Konto.

## Eine Welt auf questoria.info bauen

Vor dem Bauen mit `list_guides` die gemeinsamen Leitfäden auflisten und mit `get_guide("ablauf")` beginnen. Er führt über ein Spielkonzept (`save_concept`) zur Welt. `designregeln`, `konzeptvorlage` und `asset-quellen` ergänzen ihn. Änderungen an Leitfäden reicht `propose_guide_change` als Vorschlag ein, sie gelten erst nach der Freigabe durch den Betreiber (im Browser oder mit `decide_guide_proposal`).

Lege den [Welttyp](JSON_SCHEMA_REFERENCE.md#drei-welttypen-schema-2) beim Erstellen fest. Die Galaxie öffnet für Abenteuer die Kapitelauswahl, für Helden-RPGs den Helden-Hub und für Einzelspiele direkt die Partie. Einzelspiele brauchen keine Kapitel oder Missionen. Siehe [Beispiele](examples/world-types/README.md). Vor dem Einreichen erhält jede Welt Insel, Logo und Beschreibung mit Aufnahme. Je Kapitel sind ein Hochformatbild, mindestens drei Hauptmissionen mit Knotenbild (die letzte als `boss`) und mindestens eine Truhe vorgesehen ([Pflichtbilder](ASSET_REQUIREMENTS.md#4-galaxie-kapitelauswahl-und-kapitelpfad), [Vorlagen](image-prompts/WORLD_SCREENS.md)).

1. Mit `get_agent_guide` die eigenen Abläufe und die Anleitung zum Bauen lesen. Mit `get_identity` die erteilten Rechte lesen und mit `get_capabilities` die verfügbaren Werkzeuge, Schemaversionen und Grenzen ermitteln. `get_schema` liefert Definitionen, Beispiele und Referenzregeln pro Inhaltstyp.
2. Mit `begin_draft` eine neue Welt reservieren oder auf dem aktiven Release der eigenen Welt beginnen. Eine neue Welt mit `create_world` und einem englischen `art_style` füllen, auf Wunsch mit einem [Weltkleid](JSON_SCHEMA_REFERENCE.md#look--das-weltkleid) für den Spielrahmen. [Weltkanon](#weltkanon-story-und-beitragsrichtlinie), Gebiete, Missionen und Aufgaben mit `upsert_content`, `upsert_area` und `upsert_mission` anlegen. Zusammengehörige Änderungen mit `apply_changes` und der zuletzt bestätigten Revision übernehmen.
3. Vorhandene Medien über `search_assets` finden. Neue Medien [hochladen oder importieren](ASSET_REQUIREMENTS.md) oder [Medien beauftragen](#medien-beauftragen). Die zurückgegebenen Asset-IDs im Entwurf referenzieren.
4. Mit `validate_draft(level: "full")` prüfen, Blocker beheben und Warnungen lesen. Den Diff ansehen und die [Vorschau](#vorschau-vor-dem-veröffentlichen) der geprüften Revision öffnen.
5. Den Entwurf [einreichen und nach Zustimmung veröffentlichen](#auf-dem-server-veröffentlichen). Die veröffentlichte Welt bleibt privat, bis der Eigentümer sie [teilt oder für die Community freigibt](#teilen-und-sichtbarkeit).
6. Wenn andere die Geschichte fortsetzen sollen, [Beiträge erlauben](#weltkanon-story-und-beitragsrichtlinie), [einreichen lassen](#zu-einer-fremden-welt-beitragen) und [prüfen und übernehmen](#beiträge-zur-eigenen-welt-prüfen-und-übernehmen). Übernommene Beiträge werden mit einem neuen Release spielbar.

## Sterne, Fortschritt und Sammelziele

Für jedes neue Level und jede Erweiterung vor dem Schreiben der ersten Aufgabe festlegen, was der Spieler schaffen, verbessern und sammeln kann. Der Plan gehört ins Konzept. Nur die vom Schema unterstützten Inhalte gehören in den Entwurf. Die folgenden Punkte sind Kriterien für die Freigabe durch den Autor. Die technische Vollprüfung kontrolliert Verweise, Erreichbarkeit der Knöpfe und Sammelziele und die Länge der Folgen, nicht aber, ob das Ziel zur Geschichte passt.

| Zeitpunkt | Verbindliches Ergebnis |
|---|---|
| Level entwerfen | Pro Mission Ziel, gewertete Schritte, Weg zu jedem Stern, nächstes Sammelstück, Fundort, Vergabegrund und Bild festhalten. Pro Gebiet ein besonderes Sammelziel vorsehen. |
| Spielen | Auf der Karte abgeschlossene Missionen als Balken mit Anzahl, beste Sterne je Level und nächstes Sammelziel zeigen. Vom Einstieg über Dialoge und Aufgaben bis zur Vergabe bleiben ein kompakter Fortschrittsbalken mit Zähler, drei Sternplätze und das nächste Ziel sichtbar. In offenen Runden nur den aktuellen Abschnitt zählen. |
| Abschließen | Ergebnis des Laufs und bisherige Bestleistung unterscheidbar zeigen. Neue Stücke nach erfolgreichem Speichern mit Bild und Namen feiern. Aus der Sammlung geht hervor, wo noch fehlende Stücke zu holen sind. |
| Vorschau abnehmen | Jeden Sternwert erspielen, mit Hilfe abschließen, unterbrechen, fortsetzen und mit schwächerem und besserem Ergebnis wiederholen. Keine doppelte Vergabe, kein Verlust der Bestleistung. Bilder, Fundorte und Lesbarkeit auf schmalem Bildschirm prüfen. |

**Sterne müssen erreichbar sein.** Nach der [Sternregel](../../frontend/src/app/services/star.rules.ts) bringt ein erfolgreicher Abschluss mit gewerteten Aufgaben mindestens einen Stern. Wer mindestens die Hälfte auf Anhieb löst, erhält zwei Sterne. Wer alle auf Anhieb löst, erhält drei. Deshalb mindestens zwei getrennt gewertete Aufgaben je Level vorsehen. Mehrere Paare in einem einzigen Zuordnungsspiel zählen zusammen nur als eine Aufgabe. Reine Erzählszenen bleiben ohne eigene Wertung und gehören zur umgebenden Mission. Ein Kletterlevel ohne Tore bekommt seine Sterne mit `star_mode: "finds"`: einen für die Tür und je einen für zwei versteckte Knöpfe, auch über mehrere Läufe. Andere Missionen ohne gewertete Aufgabe zeigen keine Sterne. Keine Scheinfragen einbauen. Freiwillige Wege mit `optional: true` kennzeichnen, die Karte zählt sie getrennt. Felder und Fehlercodes stehen in der [Schema-Referenz](JSON_SCHEMA_REFERENCE.md#sterne-sammelziel-feier-und-entdeckung).

**Anzeige im Spiel.** Die Leiste über der Bühne ist bei jedem Eventtyp gleich: Aufgaben oder Funde dieses Laufs, der gespeicherte Bestwert in drei Sternplätzen und das nächste Sammelziel aus `collectible`. Antippen des Lautsprechers erklärt sie. Dialoge, erneutes Anhören und Fehlversuche erhöhen den Balken nicht. Das Ergebnis zeigt den aktuellen Lauf, ein höherer Bestwert steht darunter. Auf der Karte trägt jeder Ort seine Sterne, die Summe trennt Hauptweg und Freiwilliges. Der Autor trägt dafür nichts ein außer dem Sammelziel. Weder Fortschritt noch gewonnene Sterne im Content speichern.

**Sammelbilder gehören zum Bau.** Je Stück ein eigenes fertiges Bild im Weltstil erzeugen, hochladen und verknüpfen. [Medienvorgaben](ASSET_REQUIREMENTS.md#basis-und-belohnungen-in-v2) beachten. Karten über `reward.card_id` vormerken. Für eine Gebietsmedaille in v2 das Paket mit `medal_ids` über `first_clear_reward_ids` der abschließenden Mission vergeben. Für die Sammlung zählt das Bild am Sammelstück. Ein Paketbild allein reicht nicht. Ohne fertiges Bild, erreichbare Vergabe und sichtbaren Fundort bleibt der Bau offen.

**Für Kinder** bleiben Geschichte und Sammelstücke mit Hilfe erreichbar. Sterne laden zur freiwilligen Wiederholung ein. Sie messen keinen Lernstand. In [Numeria](../../docs/planning/2026-12-24_numeria/README.md) und [Lexoria](../../docs/planning/2026-12-24_lexoria/Lexoria.md) sind die Ziele zusätzlich bebildert und hörbar.

## Erfolgsanimationen und Easter Eggs

**Jeder Abschluss bekommt eine Reaktion der Figur, mit der gerade gespielt wurde.** Begleitet eine Figur durch die Mission, feiert sie mit. Beim ersten gespeicherten Erfolg greift die Figur die Handlung auf und zeigt den Gewinn. Bei einem neuen persönlichen Sternrekord variiert sie ihren Tanz. Bei einer Wiederholung genügt eine kurze Geste. Ein neuer Gebietsabschluss hat Vorrang vor Rekord und normalem Jubel. Nur eine Szene pro Abschluss, auch wenn mehrere Stücke hinzukommen. Hilfe ändert nichts am Jubel.

**Jede Welt bekommt versteckte, freiwillige Szenen.** Ein Detail aus der Geschichte lädt zum Ausprobieren ein. Die Pointe funktioniert ohne Lesekenntnisse und Ton. Sie geht auf Kosten einer eigensinnigen Requisite oder einer Figur, nie des Kindes. Keine Gags bei Fehlern, Wartezeiten oder Hilferufen. Weder Pflichtziele noch zusätzliche Sterne, Lernwerte oder Inventargewinne daran knüpfen. Nach der Entdeckung ist die Szene am selben Ort erneut abrufbar, auch nach einem übersprungenen Abschluss. Keine zufällige Chance, Zeitfenster oder schnellen Tippfolgen voraussetzen.

**So wird es angelegt.** Bilderfolgen sind Objekte der Art `animation`. Die Mission nennt sie in `celebration` (`first`, `record`, `repeat`, `area`, sonst `base`) und in `discovery`, dort mit Motiv und Platz auf der Ortskarte ([Felder](JSON_SCHEMA_REFERENCE.md#sterne-sammelziel-feier-und-entdeckung)). Eine Grundfolge je Figur in `base` genügt für den Anfang, weitere Varianten kommen dazu. Die Feier läuft einmal neben der ersten Auszeichnung oder dem Ergebnis und bucht nichts. Welten ohne diese Felder und fehlende Bilder behalten die gewohnte Ansicht. Ein geprüftes Beispiel liefert `get_schema("mission", 2)`.

**Abnahme ab der ersten Mission.** Überspringen und „Weiter“ funktionieren sofort. Beim Verlassen stoppen Bildfolge und Geräusch. Keine Stimme überlagert die Ansage. Bei reduzierter Bewegung zeigt ein ruhiges Schlussbild dieselbe Pointe. Auslöser sind auch mit Tastatur und Touch erreichbar, mit verständlichem Namen und getrennt von Auswahl, Vorlesen und Navigation. In der Vorschau mit Hilfe, neuem Rekord, mehreren Gewinnen, stummgeschaltetem Ton und fehlendem Medium spielen. Wiederholtes Auslösen verändert weder Vergabe noch Lernstand.

### 🥚 Easter Eggs (Spoiler für Autoren)

Je Szene Fundort, sichtbaren Hinweis, Auslöser, überraschende Reaktion, Rückkehr und [Medienbedarf](ASSET_REQUIREMENTS.md#erfolgsanimationen-und-easter-eggs) dokumentieren. Die vollständigen Auslöser stehen in den Weltkonzepten [Numeria](../../docs/planning/2026-12-24_numeria/README.md#jubel-und-easter-eggs) und [Lexoria](../../docs/planning/2026-12-24_lexoria/Lexoria.md#jubel-und-easter-eggs). Spielern die Entdeckung überlassen.

## Lokale Entwicklervorschau

In der lokalen Umgebung folgen nach `validate_draft` mit `full` und `get_draft_diff` der Export mit `export_draft` und dem Prüfhash. Der Import und das Rücksetzen der lokalen Vorschau stehen in der [Betriebsanleitung](../../backend/README.md#lokale-entwicklervorschau).

`backend/bin/local-media.php fixtures` registriert neutrale Bild- und Tondateien für die isolierten Testwelten von A und B. Diese Dateien dienen dem lokalen Durchlauf.

## Gebäude erzeugen

1. Mit `content:read` über `list_scene_generators` und `get_generator_schema` die Version und das Beispiel abrufen. Für Wand, Dach und Rahmen eigene Rasterbilder mit Rolle `texture` in derselben Welt bereitstellen.
2. Mit `draft:write` über `upsert_content` ein [generator_preset](JSON_SCHEMA_REFERENCE.md#gebäudevorschau-mit-generator_preset) anlegen. Die zurückgegebene Objekt-ID ist die `scene_id`.
3. Mit `assets:write` über `compile_scene` die `draft_id`, bestätigte `revision`, `scene_id`, `quality_target` gleich `preview` und einen `idempotency_key` senden. Den Schlüssel nur für die Wiederholung desselben Aufrufs verwenden.
4. Über `get_scene_build(build_id)` Status und Revision lesen. Bei `ready` stehen `output_asset_id`, `output_hash` und das Manifest mit Grenzen, Dreiecken und Ankern bereit. Bei geändertem Entwurf zeigt `stale` auf die ältere Build-Revision. Gleiche Generatorversion, Parameter und Material-Hashes innerhalb der Welt liefern mit neuem Aufrufschlüssel den fertigen Build direkt zurück (`cache_hit`). Eine laufende Berechnung wird ebenfalls nur einmal eingereiht.

## Medien beauftragen

Mit `assets:write` erstellt `request_asset_generation(draft_id, type, role, prompt, voice?, references?, duration_seconds?, bpm?, proposal_id?, idempotency_key)` einen Auftrag für den eigenen offenen Entwurf. `proposal_id` ordnet ihn wie bei `compile_scene` einem angenommenen Vorschlag zu. Die Antwort enthält `job_id` und `status`. Pro neuem Auftrag einen neuen Schlüssel verwenden, bei einer Wiederholung denselben. Die Anzahl der Aufträge ist nicht begrenzt; der Speicher je Konto bleibt begrenzt (`quota_asset_bytes`).

- Bei `image` eine der Rollen `background`, `map`, `card`, `answer_image`, `icon` oder `sprite` wählen. Der Abholer stellt den Stilsatz aus der Weltdefinition wörtlich vor die Motivbeschreibung. Fehlt er, folgt `STYLE_REQUIRED`. Für Antwortbilder und Icons heißen die fertigen Asset-Rollen `answer` und `achievement`. Eigene fertige Asset-IDs derselben Welt können als `references` mitgegeben werden. Diese Aufträge übernimmt Claude Code mit Zugriff auf die Originale.
- Bei `speech` die Rolle `voice`, den zu sprechenden Text als `prompt` und einen Stimmennamen als `voice` setzen. Beispiele sind `Sophie` für Orpheus, `martin` für den deutschen Kokoro-Server und `af_heart` für [Kokoro mit Torch](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md).

- Bei `music` die gleichnamige Rolle, einen originellen englischen Instrumental-Prompt, `duration_seconds` 60–180 (Standard 90), optional `bpm` 40–200 (Standard 100) angeben. Bei `sfx` dieselbe Rolle, einen Geräuschprompt und `duration_seconds` 1–2 (Standard 2). Kein Referenzbild, keine Stimme, kein footprint. Ein geeigneter lokaler Worker meldet die beiden Typen erst nach Modell-/Knoten-/FFmpeg-Prüfung. Das erzeugte Medium trägt die korrekte Rolle und Herkunft; vor dem Einbau anhören, siehe [Vorgaben](ASSET_REQUIREMENTS.md#12-musik-und-geräusche). Fertige eigene Audiodateien können weiterhin ganz normal hochgeladen werden.

Mit `content:read` zeigen `get_job_status(job_id)` und `list_jobs(world_id?, status?, cursor?)` eigene Aufträge. Ohne Abholer bleibt der Auftrag `pending`. Bei `ready` die gelieferten `asset_ids` prüfen und im Entwurf referenzieren. Bei `failed` den Grund unter `error` prüfen. [Desktop-Worker](../../tools/worker/README.md) und Claude Code verwenden denselben Vertrag.

## Vorschau vor dem Veröffentlichen

Mit `preview:read` stellt `preview_draft(draft_id, revision, mission_id?)` den Stand des eigenen offenen Entwurfs als Link `https://questoria.info/draft-preview/<token>` bereit. Der Stand wird dafür wie vor dem Einreichen voll geprüft; bei Blockern folgt `validation_failed`, dann zuerst `validate_draft` lesen. Mit `mission_id` öffnet der Link direkt diese Mission, sonst die Karte der Welt. Die Antwort enthält `preview_id`, `url` und `expires_in` (3600 Sekunden). Pro Konto gelten höchstens zehn gültige Links gleichzeitig (`quota_exceeded`). Den Link nur dem Eigentümer geben; er funktioniert nur in dessen angemeldeter Sitzung.

Die Vorschau speichert weder Spielstand noch Erfolge oder Statistik, ein Banner „Vorschau – nichts wird gespeichert“ steht dauerhaft oben. Fehlende Medien, nicht ladbare Inhalte und Fehler des Spiels meldet sie automatisch zurück; `get_preview_report(preview_id)` liefert sie zusammen mit dem Prüfbericht (`validation`, mit `warnings`) und dem Ablaufzeitpunkt. Nach Änderungen am Entwurf einen neuen Link erzeugen; der alte zeigt weiter den geprüften Stand.

## Auf dem Server veröffentlichen

Jedes neue Release braucht eine Stadt (`base.city`) und genau ein legendäres Gebäude mit je Kapitel genau einer weiteren Stufe, deren `requires` mit `mission_completed` die letzte Hauptmission des Kapitels nennt. Welten ohne Kapitel dürfen den Grundbau allein führen. Sonst lehnen `submit_for_review` und `publish_release` mit `missing_city`, `missing_legendary` oder `legendary_chapter` ab; `validate_draft(level="full")` warnt vorab. Aktive Releases bleiben spielbar, auch ein Zurückrollen prüft das nicht. Was die anderen Welten beitragen, liefert `get_city_overview(cursor?)` mit `content:read`: je spielbarer Welt Viertel, Rohstoffe, Gebäude und legendäres Gebäude des aktiven Release.

1. Als Eigentümer mit `content:read` den Stand über `get_draft_diff` prüfen und `validate_draft(draft_id, revision, level="full")` aufrufen. Erst ohne Blocker fortfahren.
2. Mit `release:submit` den zurückgegebenen `hash` als `validation_hash` an `submit_for_review(draft_id, revision, validation_hash, summary)` übergeben. Die Antwort enthält `review_id` und Manifest. Die Revision für die Freigabe aufbewahren. Jede Änderung entwertet die Einreichung.
3. Mit ausdrücklich erteiltem `release:publish` über `publish_release(review_id, approved_revision, idempotency_key)` genau diese Revision aktivieren. Der Entwurf wird geschlossen. Bei `REVISION_CONFLICT` den aktuellen Stand prüfen und neu einreichen. Bei geänderter Basis einen neuen Entwurf auf der aktiven Version beginnen.
4. Mit `content:read` über `list_releases(world_id, cursor?)` die eigenen Versionen und ihren Aktivstatus lesen. Mit ausdrücklich erteiltem `release:rollback` über `rollback_release(world_id, release_id, reason, idempotency_key)` eine ältere oder neuere Version derselben Welt aktivieren. Der Grund steht im Audit. Spieler wechseln beim nächsten Besuch von Karte oder Basis; eine angefangene Mission geht unverändert mit und beginnt nur dann von vorn, wenn sie selbst geändert wurde.

Pro Welt und Wechsel einen neuen Schlüssel verwenden. Nach einem Verbindungsabbruch denselben Aufruf mit identischem Schlüssel wiederholen. Er liefert das gespeicherte Ergebnis auch dann, wenn inzwischen eine andere Version aktiv ist.

## Teilen und Sichtbarkeit

Eine veröffentlichte Welt ist zunächst privat: nur der Eigentümer spielt sie. Mit `content:read` zeigt `get_world_access(world_id)` die eigene Rolle (`owner`, `shared` oder `community`) und die Sichtbarkeit, dem Eigentümer zusätzlich `share_count` und `policy_revision`.

- **Mit einzelnen Konten teilen:** mit ausdrücklich erteiltem `world:share` über `share_world(world_id, username, idempotency_key)` per Benutzername. Ein unbekannter Name ergibt `not_found`, der eigene `self_share`. `list_world_shares(world_id, cursor?)` nennt Benutzernamen und Datum der Freigabe und ist nur für den Eigentümer sichtbar. Mit `world:share:revoke` nimmt `revoke_world_share(world_id, username)` die Freigabe sofort zurück: jede neue Anfrage dieses Kontos an Katalog, Inhalte und Medien endet mit 404. Wer eine geteilte Welt nicht mehr sehen will, entfernt sie mit `leave_shared_world(world_id)` aus der eigenen Galaxie.
- **Für alle angemeldeten Konten zeigen:** mit ausdrücklich erteiltem `community:publish` über `set_world_visibility(world_id, expected_policy_revision, visibility, confirm_title)` auf `community` stellen. `confirm_title` muss genau dem Welttitel des aktiven Release entsprechen, `expected_policy_revision` dem Wert aus `get_world_access`. Zurück auf `private` nimmt die Welt aus dem Katalog der anderen; Freigaben bleiben davon unberührt. Neu für die Community zugänglich wird nur ein Release mit Basis und bestandenem Fortschrittsnachweis, sonst `missing_base_contract`. Das prüfen Umschalten, `publish_release` und `rollback_release` einer Community-Welt. Ein Release, der schon für die Community aktiv war, bleibt spielbar und lässt sich zurückrufen.

`list_worlds` filtert mit `own`, `playable`, `shared` (mit dir geteilt) und `community` (für alle sichtbar). In der Galaxie behält jede Welt ihren festen Platz; Filter und Suche blenden nur aus.

## Weltkanon, Story und Beitragsrichtlinie

Eine Welt hat eine zusammenhängende Geschichte, die für Autoren und spätere Mitwirkende festgehalten wird, nicht für Spieler. Mit `draft:write` legst du sie über `upsert_content` an: `world_bible` (genau eines je Welt: `premise`, `tone`, `art_direction`, `facts`, `open_threads`), `story_arc` (Titel, Zusammenfassung, `area_ids`, `mission_ids`) und `story_fact` (`text`, optional `revealed_by_mission`). Lege den Kanon zuerst an, dann Gebiete und Missionen; `get_schema` nennt Beispiele und Bezugsregeln. Ein Bezug auf ein unbekanntes Gebiet oder eine unbekannte Mission blockiert die Vollprüfung. Die Spieler-API liefert Kanon, Bögen und Fakten nie aus.

- **Lesen:** `get_world(world_id, context)` liefert dem Eigentümer zusätzlich den Abschnitt `story` mit `bible`, `arcs`, `facts` und `graph`. `graph.edges` zeigen die Freischaltung der Engine: Jede Mission wartet auf die vorherige derselben Karte, die erste einer Etappe auf die letzte der vorigen. `get_draft_diff` nennt unter `story_impact` neue, geänderte und entfernte Fakten, Bögen und Kanten.
- **Ablösen:** `deprecate_content(draft_id, expected_revision, kind, id, replacement_id?, idempotency_key)` markiert ein Objekt des Entwurfs als ersetzt. Ein nicht abgelöstes Objekt, das darauf verweist, blockiert die Vollprüfung; der Hinweis nennt `replacement_id`. Der Ersatz muss dieselbe Art haben und selbst aktuell sein. Abgelöste Missionen und Gebiete müssen nicht mehr erreichbar sein. Die ID bleibt für immer reserviert. Nicht ablösbar sind `world`, `galaxy_entry`, `arc_overview`, `cards` und `world_bible`.
- **Beitragsrichtlinie:** `set_contribution_policy(world_id, expected_policy_revision, enabled, allowed_kinds)` schaltet Beiträge an oder aus und legt fest, für welche Arten sie erlaubt sind. `expected_policy_revision` stammt aus `get_world_access`, derselbe Zähler wie bei der Sichtbarkeit. Die Antwort enthält immer `requires_owner_review: true`: Jeder Beitrag geht durch die Prüfung des Eigentümers, das lässt sich nicht abschalten.

## Zu einer fremden Welt beitragen

Zu einer Welt, die du spielen darfst und deren Eigentümer Beiträge eingeschaltet hat, kannst du einen Beitrag anlegen: neue Missionen, Gebiete, Events oder Belohnungen, je nach `allowed_kinds` der Richtlinie. Ein Beitrag ändert nie den Live-Stand. Er ist ein eigener Entwurf, den der Eigentümer prüft.

- **Grundlage lesen:** `get_world(world_id, {release_id})` liefert dir Gebiete und den Kanon (`story`), `list_content` und `get_content` mit `{release_id}` die Definitionen des veröffentlichten Stands. Entwürfe und private Medien des Eigentümers siehst du nie.
- **Anlegen:** `begin_contribution(world_id, base_release, purpose)` mit dem aktiven Release (Scope `contribution:create`). Die Antwort nennt `contribution_id`, `draft_id` und die erlaubten Arten. Der Entwurf enthält den Stand des Release. Ist die Richtlinie aus, fehlt das Spielrecht oder gehört dir die Welt selbst, lautet die Antwort `not_found`.
- **Bearbeiten:** Mit `draft_id` wie jeden Entwurf (`upsert_*`, `apply_changes`, `validate_draft`, `get_draft_diff`, Medien-Upload und Aufträge). Eine Art außerhalb von `allowed_kinds` wird mit `kind_not_allowed` abgelehnt; es gelten die Arten vom Zeitpunkt des Anlegens. Neue Objekte bekommen neue IDs, eine bereits vergebene ID ergibt `id_taken`. Verwenden darfst du Medien des Basisreleases und eigene Medien dieses Beitrags.
- **Einreichen:** `submit_contribution(contribution_id, revision, validation_hash, summary, story_impact, asset_rights)` (Scope `contribution:submit`) nach `validate_draft` mit `level: full`. `story_impact` beschreibt in eigenen Worten, was der Beitrag an der Geschichte ändert. `asset_rights` enthält für jedes neue Medium, das der Entwurf verwendet, genau einen Eintrag `{asset_id, license, grants_world_use: true}`: Das Medium bleibt deins, die Einreichung erlaubt seine Nutzung in dieser Welt. Jede spätere Änderung setzt den Beitrag zurück auf `draft`; dann neu prüfen und einreichen.
- **Verfolgen:** `list_contributions(world_id?, status?)` zeigt deine eigenen Beiträge und als Eigentümer die eingereichten Beiträge zu deinen Welten. `get_contribution(contribution_id)` liefert Basis, Revision, Diff mit `story_impact`, die geänderten Definitionen, den Prüfbericht der Einreichung, neue Medien mit Lizenz, die Entscheidungen des Eigentümers mit Begründung (`decisions`) und Konflikte gegen den inzwischen aktiven Release. Unfertige Beiträge sieht der Eigentümer nicht.
- **Auf neuen Release heben:** Hat der Eigentümer inzwischen eine neue Version veröffentlicht, hebt `rebase_contribution(contribution_id, expected_revision, new_base_release)` (Scope `contribution:create`) den Beitrag auf den aktiven Release. Objekte, die du nicht geändert hast, kommen aus dem neuen Release, deine Änderungen bleiben. Hat der Eigentümer dieselben Objekte anders geändert, bleibt alles unverändert, die Antwort lautet `MERGE_CONFLICT` und `conflicts` nennt Art, ID und Grund. Nach dem Rebase steht der Beitrag auf `draft`, eine Zustimmung verfällt: neu prüfen und einreichen.
- **Zurückziehen:** `withdraw_contribution(contribution_id, expected_revision)` schließt den Beitrag und seinen Entwurf, solange er nicht übernommen ist.

## Beiträge zur eigenen Welt prüfen und übernehmen

Als Eigentümer entscheidest du über jede eingereichte Revision einzeln. Prüfen und Übernehmen brauchen die Rechte `contribution:review` und `contribution:merge`. Im Profil lassen sie sich getrennt ausschalten.

- **Ansehen:** `get_contribution(contribution_id)` wie oben. Spielbar ansehen mit `preview_draft(contribution_id, revision)` statt `draft_id` (zusätzlich `contribution:review`); `revision` ist die eingereichte Revision. Der Link gehört dir, der Mitwirkende sieht ihn nicht.
- **Entscheiden:** `review_contribution(contribution_id, expected_revision, diff_hash, decision, reason)` mit `decision` `approve`, `request_changes` oder `reject` und einer Begründung. `expected_revision` und `diff_hash` stammen aus `get_contribution` (`submission.revision`, `submission.diff_hash`); eine ältere Revision oder ein anderer Hash wird abgelehnt. `reject` schließt den Beitrag endgültig. Nach `request_changes` ändert der Mitwirkende und reicht neu ein. Nach `approve` kann er nichts mehr ändern.
- **Übernehmen:** `merge_contribution(contribution_id, approved_revision, expected_target_revision, target_draft_id?, idempotency_key)` schreibt genau den zugestimmten Diff in einen Entwurf von dir: in einen offenen Entwurf `target_draft_id` mit dessen aktueller Revision, oder ohne `target_draft_id` in einen neuen Entwurf auf dem aktiven Release (dann `expected_target_revision: 0`). Abgeglichen wird je Objekt gegen den Basisrelease des Beitrags: Hast du dasselbe Objekt inzwischen anders geändert, lautet die Antwort `MERGE_CONFLICT` mit `conflicts`, und nichts ändert sich. Jedes neue Medium braucht eine Freigabe mit Lizenz `own`, `CC0-1.0` oder `CC-BY-4.0`, sonst `RIGHTS_REVIEW_REQUIRED`. Hätte der Entwurf danach Blocker, lautet die Antwort `validation_failed` mit `blockers`, ebenfalls ohne Änderung. Übernommene Medien bleiben im Besitz des Mitwirkenden, du darfst sie ab jetzt in dieser Welt verwenden.
- **Veröffentlichen:** Die Übernahme ändert noch nichts am Spiel. Erst `validate_draft`, `submit_for_review` und `publish_release` machen die neue Version spielbar; Spielstände bleiben erhalten. Das Manifest nennt unter `contributions` die übernommenen Beiträge mit Mitwirkendem und Zusammenfassung und unter `asset_credits` Herkunft, Lizenz und Besitzer jedes Mediums.

## Dateien

| Datei | Zweck |
|---|---|
| `JSON_SCHEMA_REFERENCE.md` | Vollständige, verbindliche Struktur aller Content-JSON-Dateien |
| `LLM_WORLD_BUILDER_PROMPT.md` | Copy-Paste-Prompt für Claude/ChatGPT/Gemini, der eine komplette Welt erzeugt |
| `CLIENTS.md` | ChatGPT, claude.ai, Codex CLI und Claude Code verbinden, Rechte wählen und Medien übertragen |
| `ASSET_REQUIREMENTS.md` | Welche Dateien (Bilder, Audio) in welchem Format wo liegen müssen |
| `image-prompts/` | Bild-Prompt-Werkstatt: Modellwahl und Einstellungen plus Vorlagen für Hintergründe, Sprites, die drei Weltbildschirme, Sammelkarten, Bildantworten und die Stadt |
| `image-tools/` | Freistellen, skalieren, Stadtbilder ins Zielformat bringen |
| `voice-tools/` | Sprach-Werkstatt: Skripte, die aus den Dialogtexten lokal Sprachdateien erzeugen |
| `concepts/` | Zwei ausgefüllte Spielkonzepte als Vorlage: „Klettern und Stadt“ und „Kleine Rätselwelt“ |
| `examples/laternenhof/` | Vollständige Beispielwelt mit Klettern, Kraft, Stadt, Sternen, Feiern und Erfolgen |
| `examples/m3/` | Zwei Basiswelten (Signalhafen, Wolkengarten), ein Beitrag mit Negativfall und ein Folgerelease als MCP-Eingaben samt Salden, Medienherkunft und Berichten |

Für das Erzeugen selbst gibt es drei Skills, die eine frische Sitzung ohne
Vorwissen bedienen kann: `krea2-bilder` und `flux2-bilder` für die Bilder,
`vertonung` für die Sprachausgabe einer Welt.

## Designentscheidungen, die hier verbindlich gelten

- **Eine Episode ist eine Eventliste, sonst nichts.** Dialog, Rätsel,
  Erkundung, Kampf und Belohnung sind gleichrangige Events derselben
  Erzählung — es gibt genau einen Ablaufmechanismus
  ([ADR-004](../../docs/decisions/004-event-engine.md)). Kein separater
  Dialogordner, keine feste Abfolge „erst reden, dann rätseln".
- **Story-Events inline, Aufgaben referenziert.** `dialog`, `reward` und `pokemon_catch` tragen ihre Konfiguration direkt in der Mission. Aufgaben mit Lernstufenvarianten werden über `config.ref` referenziert. Kletterlevel (`platformer`, ab Version 2) dürfen beides.
- **Zwei feste Bühnenplätze (`left`/`right`), keine freien Koordinaten.**
  Pro Dialogzeile wird nur Sprite, Name und Text konfiguriert — Position und
  Sprechblasen-Ausrichtung ergeben sich automatisch aus dem gewählten Platz.
- **„Gameplay-Event", nie „Minispiel", „Puzzle" oder „Rätsel".** Das
  Repertoire ist offen für alles, was sich per `ngComponentOutlet` laden
  lässt — Multiple Choice ist der Anfang, nicht das Konzept.
- **Mehrere Kapitel pro Welt sind Standard, kein Sonderfall.** Eine Welt bildet typischerweise mehrere Story-Arcs ab, jeden mit eigenem Gebiet.
- **Die Lage von Kapiteln und Knoten berechnet das Spiel** ([ADR-057](../../docs/decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)). Autoren bestimmen Reihenfolge, Knotenart und Bild.
- **Fortschritt gehört nie ins Content.** Was ein Kind geschafft, gesammelt
  oder eingestellt hat, liegt im Spielstand. Content ist für alle gleich.
- **Sammelkarten sind fertige Bilder.** Die Engine erzeugt keine Karten, sie
  zeigt und druckt sie. Kartenrahmen und Motive entstehen vorher als PNG.
- **Jeder vorgelesene Text hat eine eigene Fassung.** `text_simple` ist kein
  Duplikat von `text`, sondern die kindgerechte Kurzform.

## Pflegepflicht — nicht verhandelbar

Jede Engine-Änderung, die das Content-Format betrifft, ist erst fertig, wenn
das ganze Toolkit mitgezogen wurde — vor allem ein neuer Eventtyp in der
Tabelle aus `JSON_SCHEMA_REFERENCE.md` Abschnitt 5.0. Ein Typ wird dort erst
eingetragen, wenn die zugehörige Angular-Komponente existiert.

**Definition of Done bei Schema-Änderungen:**

1. `JSON_SCHEMA_REFERENCE.md` aktualisieren — Feld dokumentieren, Beispiel anpassen
2. `LLM_WORLD_BUILDER_PROMPT.md` aktualisieren — neue Regel/Constraint aufnehmen
3. `ASSET_REQUIREMENTS.md` aktualisieren, falls neue Asset-Typen nötig sind
4. `image-prompts/` aktualisieren, falls neue Bildtypen nötig sind — neue
   Vorlage anlegen und in `image-prompts/README.md` eintragen
5. `voice-tools/` aktualisieren, falls sich die Dialogfelder, die Herkunft der
   `character_id` oder die Audio-Benennung ändern — die Skripte lesen das
   Episodenformat direkt und brechen still, wenn es sich unter ihnen wegdreht
6. `docs/design/README.md` prüfen, falls die Änderung das Zielbild betrifft
7. Gleicher Pull Request wie die Engine-Änderung. Kein „mach ich später".

Wird das nicht eingehalten, generieren LLMs gegen ein Schema von letzter
Woche — und du debuggst Montagmorgen ein Event, das nie geladen hätte
werden können. Selbst verschuldet, vermeidbar, unnötig.

## Status-Markierung

🟡 markiert offene Design-Hinweise, keinen Verifikationsstatus. Das
Content-Schema selbst ist seit Meilenstein 3 gegen die laufende Engine
verifiziert (Testwelt spielte alle fünf damaligen Eventtypen durch, seit
19.08.2026 entfernt) — die Verifikation hält seither auch an echtem Content
(`pokemon`, bis 23.08.2026 `pokemon_lesen`). Die seither hinzugekommenen Typen `sorting` und
`number_line` tragen dort je eine Probe-Aufgabe im Vertania-Wald.

### Manipulative Mathematik

`quantity_board`, `cell_grid` und `measuring_tool` (Schema V2) sind eigenständige interaktive Werkzeuge mit gemeinsamer Frage-, Vorlese- und Wertungslogik. Konfigurationen und Beispiele liefert `get_schema`; die Referenz beschreibt Mengenregeln, Zellregeln und Instrumentenskalen. Inline ist `free_play` eine unbewertete Simulation.

### Lernaufgaben anlegen

1. Lernziel mit `list_learning_objectives` im Datenbankkatalog suchen, keine eigenen IDs erfinden; ergänzende Ziele über `save_learning_objective` anlegen.
2. Anpassbare Aufgaben in einen V2-`data_pool` legen: eindeutige Einträge, `learning_objective`, bei Rechenaufgaben `check.expression` und exakt das von der Mission gebundene Lösungsfeld. Bild/Ton als passende typisierte `$asset`-Referenz. Keine `$content`-Verweise in anpassbaren Pools.
3. Mission nennt `data_pool_ids`, zieht mit `generate` und bindet die Felder an tatsächliche Aufgaben. Die Mission selbst legt Abläufe, Anzahl und Belohnungen fest. Reine Spielmissionen bleiben ohne Lernpool möglich.
4. Nach Vollprüfung und Veröffentlichung `get_task_sets` für das erlaubte Lernprofil verwenden, die gezeigten Typen/Filter berücksichtigen. `save_task_set` zunächst mit `dry_run: true` prüfen. Ein `job:<job_id>` kann in einem Medienfeld auf einen eigenen Weltauftrag warten. Nur fertige passende Versionen werden aktiv; eine bestehende Version bleibt beim laufenden Spiel fest gebunden. `activate_task_set` mit `null` stellt für neue Läufe den Standard wieder her.

Plane für jeden Pool mit adaptiver Fachstufe mindestens acht Einträge pro Stufe (1–3) ein. Setze `stage` je Eintrag und ergänze bei Bedarf `help_text` und `help_audio_path`. Halte auch auf Stufe 1 Aufgaben ohne fachlichen Hinweis bereit.

Ein vollständiger Beispiel-Snapshot mit zwei persönlichen Sätzen steht unter [examples/lernen](examples/lernen/README.md).
