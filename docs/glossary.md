# Glossar — Questoria

Ein Begriff, eine Bedeutung. Neu abgeklärte Fachbegriffe hier ergänzen, sobald sie im Code, in Docs oder Tickets auftauchen.

## Produktmodell (seit 15.12.2026, ADR-026)

Die Hierarchie ist Galaxie → Welt → Gebiet → Mission → Event. Im Code heißen die Ebenen weiter wie bisher; die rechte Spalte nennt die technische Entsprechung (Masterplan § 1.2). Umbenannt wird erst, wenn eine Stelle ohnehin angefasst wird.

| Begriff | Bedeutung |
|---|---|
| Galaxie | Die gemeinsame Entdeckungskarte aller Welten, die ein Account sehen darf. Technisch `main-hub` mit `ui/world-field` ([ADR-057](decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)); ihre Welten kommen aus dem Weltkatalog in der Datenbank ([ADR-030](decisions/030-release-schnitt.md)). |
| Welt | Ein vollständiges Spiel-Paket mit eigener Geschichte, eigenen Gebieten, eigener Basis und Wirtschaft, genau einem Owner und einer global eindeutigen `world_id`. Technisch Theme / `WorldConfig` / `themeId`. Der Slug darf sich zwischen Welten wiederholen. |
| Gebiet | Ein Abschnitt einer Welt mit eigenem Kapitelpfad, Atmosphäre und Freischaltbedingung. Auf dem Bildschirm heißt es Kapitel. Technisch Etappe bzw. Arc mit seinem `maps[]`-Eintrag; vorhandene IDs bleiben. |
| Mission | Ein spielbares Abenteuer mit Ziel und Belohnung, abgespielt als Eventliste. Technisch Episode (`episodeId`). |
| Basis | Persönlicher, dauerhafter Ort eines Spielerprofils in einer Welt: Gebäude, Produktion, Ausbau. Ein Welt-Feature mit eigener Route und eigenem Zustand im Spielstand, kein Event. |
| Entwurf / Draft | Veränderlicher Arbeitsstand einer Welt auf der Autorenebene, mit Revision und Basis-Release. Privat für seinen Ersteller; wird nie an Spieler ausgeliefert ([ADR-027](decisions/027-autorenebene-php-mcp-auf-strato.md)). |
| Release | Unveränderlicher, geprüfter Stand einer Welt mit Manifest (`release_id`, Hashes, Vorgänger, Autor, Zeit). Eine Welt zeigt auf genau einen aktiven Release; Rollback setzt den Zeiger zurück ([ADR-030](decisions/030-release-schnitt.md)). |
| Entwicklervorschau | Lokaler Spielbetrieb mit importiertem Release in einem isolierten Datenbankkatalog. Der Import übernimmt ein voll geprüftes MCP-Exportpaket. Das Rücksetzen wechselt den aktiven Zeiger zu einem früher importierten Release. |
| Owner | Der eine Account, dem eine Welt gehört. Nur er veröffentlicht Releases der Welt und genehmigt Beiträge. Sieht nie fremde Spielstände ([ADR-028](decisions/028-besitz-rechte-und-beitraege.md)). |
| Beitrag / Contribution | Isolierter Änderungsvorschlag eines anderen Creators (Contributor) zu einer fremden Welt, auf einem veröffentlichten Release und mit eigenem Entwurf. Wird erst durch ausdrückliche Owner-Zustimmung einer exakten Revision übernommen, und erst ein neuer Release macht ihn sichtbar ([ADR-028](decisions/028-besitz-rechte-und-beitraege.md)). |
| Mitwirkender / Contributor | Account, der einen Beitrag zu einer fremden Welt anlegt. Darf das nur bei eingeschalteter Beitragsrichtlinie und mit Spielrecht auf den aktiven Release; liest dann dessen Definitionen und Kanon, nie Entwürfe, private Medien, Freigaben oder Spielstände des Owners. Neue Medien seines Beitrags bleiben seine; die Einreichung gibt sie für genau diese Welt frei. |
| Übernahme / Merge | Der Owner schreibt den zugestimmten Diff eines Beitrags in einen eigenen Entwurf. Abgleich je Objekt gegen den Basisrelease des Beitrags (dreiseitig); ein Objekt, das Owner und Beitrag verschieden geändert haben, ist ein Konflikt und verhindert die ganze Übernahme. Spielbar wird sie erst mit dem nächsten Release, dessen Manifest Beitrag und Mitwirkenden nennt. |
| Rebase | Der Mitwirkende hebt seinen Beitrag auf den inzwischen aktiven Release: unveränderte Objekte kommen aus dem neuen Release, seine Änderungen bleiben. Danach ist der Beitrag wieder Entwurf, eine Zustimmung verfällt. |
| Beitragsrichtlinie | Schalter je Welt mit den Arten (`allowed_kinds`), die ein Beitrag ändern darf. Ein Beitrag behält die Arten vom Zeitpunkt seines Anlegens. Die Prüfung durch den Owner ist nicht abschaltbar. |
| Creator | Ein Account in der Rolle, Welten zu bauen oder Beiträge einzureichen. Rollen sind weltbezogen: derselbe Account ist Owner seiner Welt und Contributor einer anderen. |
| Capability | Eine von der Plattform angebotene, versionierte Fähigkeit (Eventtyp, Controller, Generator, Material- oder Lichtprofil) mit Schema, Grenzwerten und Status `available`/`experimental`/`retired`. Agenten erfahren über `get_capabilities`, was es gibt; Content darf nur `available` nutzen (Masterplan § 4.4). |
| Aufgabensatz (`task_set`) | Unveränderliche Version persönlicher Einträge eines Datenpools, pro Profil/Welt aktiviert; ein Missionslauf bindet die tatsächlich gespielte Version. |
| Lernprotokoll | Je bewerteter Aufgabe gesicherte Antworten und Lernziel-Referenzen, einschließlich der verwendeten persönlichen Aufgabensatz-Version. |
| Lernprofil | Ergebnisse und Regeln je Spielerprofil und Lernziel. Die Fachstufe steuert die Aufgabenauswahl. Eine gesonderte Spielstufe kann die Mechanikvariante bestimmen. |
| Weltmedium | Für ein Release oder als gemeinsam verwendbares Medium einer Welt freigegebenes Asset mit passender Rolle. |
| Datenpool (`data_pool`) | Benannte Sammlung von Elementen einer Welt, aus der mehrere Missionen wählen. Eigenes Objekt im Entwurf und Release, nur in Katalogversion 2. Abgrenzung: `pool` innerhalb einer Lernstufe variiert Fassungen einer einzelnen Aufgabe ([ADR-038](decisions/038-datenpools-und-dynamische-felder.md)). |
| Missionskontext | Typisierte Ergebnisse eines Laufs in den Bereichen `round` und `mission`, die spätere Schritte über `$bind` lesen. Endet mit der Runde bzw. dem Lauf, nie Teil des dauerhaften Fortschritts. |
| Spielkonzept / Konzept | Markdown-Dokument eines Nutzers mit Versionen und Dateien, in dem eine Spielidee entsteht. Kann mit einer eigenen Welt verknüpft sein, gehört aber zu keinem Release. Eigentümer und Betreiber lesen es, ändern darf es nur der Eigentümer ([ADR-048](decisions/048-konzepte-und-leitfaeden-als-dokumente.md)). |
| Leitfaden | Gemeinsames Markdown-Dokument für alle, die Welten bauen, mit fester Kennung (`ablauf`, `designregeln`, `konzeptvorlage`, `asset-quellen`) und Verlauf. Betreiber und Autoren lesen ihn und schlagen Änderungen vor, wirksam werden sie erst durch den Betreiber im Browser ([ADR-048](decisions/048-konzepte-und-leitfaeden-als-dokumente.md)). |
| Autorenebene | Der getrennte Schreibweg für Content: MCP-Endpunkt im PHP-Backend mit OAuth-Anmeldung, Scopes und Besitzprüfung. Die Spieler-API bleibt read-only ([ADR-027](decisions/027-autorenebene-php-mcp-auf-strato.md)). |
| Scope | Eine Berechtigung eines MCP-Tokens (`content:read`, `draft:write`, ...). Scopes begrenzen, was ein Token überhaupt darf; ob es ein bestimmtes Objekt darf, entscheidet zusätzlich der Besitz. Wirksam ist ein Recht nur, wenn es die Rolle erlaubt und es weder am Konto noch an der Verbindung abgeschaltet ist. |
| Spielstandrevision | Zähler je Profil und Welt, den der Server bei jedem Schreiben erhöht. Geschrieben wird nur mit der erwarteten Revision; ein Konflikt wird gemeldet statt überschrieben ([ADR-031](decisions/031-spielstandrevisionen.md)). |

## Engine und Spiel

| Begriff | Bedeutung |
|---|---|
| Weltkleid (`look`) | Vier Farben, Titelschrift, Kantenform und Naht, mit denen eine Welt den gemeinsamen Spielrahmen einfärbt. Freiwillig, sonst gilt der neutrale Rahmen ([ADR-049](decisions/049-rahmen-und-weltkleid.md)). Abgrenzung: `art_style` beschreibt den Stil der Bilder, nicht die Oberfläche. |
| Kletterlevel (`platformer`) | Event mit Laufen und Springen auf einem Level aus Textzeilen, bis zur Tür am Ziel |
| Fragentor | Stelle im Kletterlevel mit Frage, Antwortblöcken und Schranke. Zugleich Haltepunkt. Geantwortet wird durch Stehenbleiben auf einem Block |
| Sackgasse | Platz im Kletterlevel, von dem kein Weg mehr zu Tür, Haltepunkt oder Antwort führt. Ein Sturz gilt nicht als Sackgasse, er führt zum Haltepunkt zurück |
| Fäden, Knöpfe, Fundstücke | Fundsachen im Kletterlevel. Fäden zählen bei jedem Lauf, Knöpfe und Fundstücke je Mission einmal. Welcher Rohstoff daraus wird, legt die Welt in `loot` fest |
| Kraft (`power`) | Dauerhafte Fähigkeit im Klettern, die an einem geflickten Ding hängt: Schirm (`glide`) oder Laterne (`light`). Abgrenzung: Die Helfer aus Kästchen im Level wirken nur kurz ([ADR-051](decisions/051-kraefte-als-gegenstaende.md)) |
| Flicken (`repair_item`) | Ein kaputtes Ding einmalig mit Rohstoffen ganz machen |
| Atelier | Bildschirm der Basis, in dem die kaputten und geflickten Dinge einer Welt hängen |
| Stadt (`base.city`) | Basis mit Vierteln, Wasser, Straßen und Wahrzeichen. Freiwillig, sonst ist die Basis ein einziges Viertel ohne Straßen ([ADR-052](decisions/052-stadtregeln.md), gezeichnet nach [ADR-053](decisions/053-gemalte-stadt-auf-2d-canvas.md)) |
| Viertel (`district`) | Teil der Stadt, der mit einer Bedingung aufgeht und erst dann Bauland ist |
| Kaufviertel, Randstück | Bauland gegen Spielwährung: ein Viertel mit `costs` oder ein aus `city.expansion` erzeugtes Stück jenseits des Rasters ([ADR-059](decisions/059-bauland-und-wachsende-stadt.md)) |
| Wahrzeichen, Ruine (`landmark`) | Bauwerk mit festem Platz. Mit Kosten steht dort zuerst eine Ruine, die der Spieler einmal aufbaut (`restore_landmark`) |
| Legendäres Gebäude (`legendary`) | Das eine geschenkte Gebäude einer Welt. Der Grundbau liegt im Inventar, je Kapitel kommt eine Stufe dazu, deren `world_bonus` nur dieser Welt hilft. Nicht abreißbar, nicht zweimal baubar |
| Bewohner, Arbeitende | Bewohner kommen aus Wohnhäusern, Arbeitende brauchen andere Gebäude. Mehr Arbeitende als Bewohner lässt kein Bau zu |
| Inventar (`stored`) | Eingelagerte Gebäude samt Stufe. Sie belegen keinen Platz, erzeugen nichts, zählen zur Höchstzahl und lassen sich kostenlos wieder hinstellen. Abgrenzung: Das Lager hält Rohstoffe |
| Umbau (`rearrange`) | Modus, in dem Gebäude versetzt, eingelagert und hingestellt werden. Gebucht wird erst mit „Speichern“, je Welt als ein Zug; „Rückgängig“ verwirft den Entwurf |
| Freude (`joy`) | Wert der Gebäude, der Rezeptdurchgänge um höchstens die Hälfte ergiebiger macht |
| Gebäudelager | Ware, die ein Gebäude von selbst herstellt und die bis zum Abholen dort bleibt, `storage_cycles` Durchgänge, ohne Angabe 10 ([ADR-058](decisions/058-dauerproduktion-mit-gebaeudelager.md)). `order` heißt im Pflichtweg und im Zug `start_order` die Wahl des Rezepts. Nicht zu verwechseln mit Medien- und Entwicklungsaufträgen (`jobs`) |
| Medienauftrag | Auftrag an den Desktop-Worker: Bild, Sprachzeile oder Gebäude für einen Entwurf (`image`, `speech`, `scene_compile`) |
| Vorschlag (`proposal`) | Spielkonzept, das ein Autor zur Umsetzung eingereicht hat: eingereicht, angenommen oder abgelehnt. Annehmen erzeugt einen Planauftrag. Nicht zu verwechseln mit Vorschlägen für Leitfäden ([ADR-055](decisions/055-eine-auftragswarteschlange.md)) |
| Entwicklungsauftrag | Auftrag zur Weiterentwicklung von Questoria: planen, umsetzen, Inhalt oder Handarbeit (`plan`, `implement`, `content`, `asset`). Der Betreiber übernimmt ihn, liefert ein Ergebnis und nimmt es ab ([ADR-055](decisions/055-eine-auftragswarteschlange.md)) |
| Idee | Bauplan, den der Spieler mit Rohstoffen kauft. Schaltet ein Gebäude oder eine Ausbaustufe frei |
| Themenwelt / Theme | Technischer Name einer Welt (siehe oben), definiert durch `world_config.json`. Enthält Maps, Episoden, Events und optional Lernstufen. |
| Lernstufe / Difficulty Level | **Optionale Mechanik** einer Welt: datengetriebene Schwierigkeitsstufe für Lernaufgaben (z.B. "matrose"/"navigator"/"kapitaen"). Story bleibt gleich, nur die Event-Varianten skalieren. Getrennt von einer Action-Herausforderungsstufe. Welten ohne Lernaufgaben brauchen keine. |
| Arc / Map | Ein Story-Arc einer Welt mit eigenem Kapitelpfad. Eine Welt hat standardmäßig mehrere Arcs/Maps. |
| Etappe | Der Eintrag eines Arcs in `arc_overview.stages[]`, auf dem Bildschirm seine Kapitelkarte. Eine Etappe entspricht genau einer Map/einem Arc. |
| Weltinsel | Die freigestellte Insel, die in der Galaxie für eine Welt steht (`galaxy_entry.cover`). |
| Kapitelauswahl | Der Bildschirm einer Welt mit je einer Hochformatkarte pro Kapitel. |
| Kapitelpfad | Der Bildschirm eines Kapitels: die Hauptmissionen von links nach rechts, Freiwilliges als Abzweig. Die Lage berechnet das Spiel ([ADR-057](decisions/057-drei-ebenen-galaxie-kapitel-pfad.md)). |
| Knotenart (`kind`) | Form eines Knotens im Kapitelpfad: `level`, `special`, `boss` (nur die letzte Hauptmission) oder `reward`. |
| Truhe | Freiwilliger Knoten der Art `reward`, der nur Belohnungen vergibt. |
| Banner | Das Feld am unteren Rand des Kapitelpfads, das den gewählten Knoten mit Trophäenbelohnungen und Start zeigt. |
| Episode | Ein Abenteuer an einem Ort: Hintergrund plus eine **Eventliste**, die die Engine der Reihe nach abspielt. Alles in einer JSON-Datei, kein separates Dialog-System. Produktbegriff: Mission. |
| Event / Gameplay-Event | Ein Baustein der Erzählung, den die Engine als eigene Angular-Komponente kennt (`type`). Dialog, Rätsel, Erkundung, Kampf und Belohnung sind gleichrangig — es gibt keinen Sonderweg für Dialoge und kein Synonym „Minispiel/Rätsel/Puzzle". |
| Event Engine | Der eine Ablaufmechanismus im Frontend: spielt eine Eventliste ab, wählt pro Event die Komponente, sammelt das Ergebnis ein. Es gibt genau einen. |
| Event Loader | Die Stelle, die einen Eventtyp über `ngComponentOutlet` auf seine Komponente abbildet. Kein `@switch` im Ablauf-Gerüst. |
| Eventtyp (`type`) | Der Schlüssel, unter dem ein Event seine Komponente findet (`dialog`, `multiple_choice`, ...). Geschlossene Wertemenge, gepflegt in `JSON_SCHEMA_REFERENCE.md` Abschnitt 5.0 — ein Typ steht dort erst, wenn seine Komponente existiert. |
| Event-Konfiguration | Die Daten, mit denen ein Event bespielt wird (`config`). Leichte Events tragen sie inline in der Episode, Events mit Lernstufen-Varianten in einer eigenen Datei unter `events/`, referenziert über `config.ref`. Die Engine löst `config.ref` und die Variante der aktiven Lernstufe auf, bevor eine Komponente die Konfiguration sieht — eine Event-Komponente lädt nie selbst nach. |
| Node | Ein Knoten im Kapitelpfad (`maps[].nodes[]`), der eine Episode startet oder nur einen Hinweis zeigt. |
| Ort | Anzeigename eines Node — der Punkt, an dem die Episode spielt. |
| Bühnenplatz (`left`/`right`) | Die zwei einzigen festen Positionen für Dialog-Sprites. Keine freien x/y-Koordinaten. Gilt nur für Dialoge; 3D-Szenen rechnen in Metern (rechtshändig, Y oben). |
| Content-Repository | Entwürfe und unveränderliche Releases in MySQL mit Dateiablage außerhalb des Webroots. Autoren ändern Entwürfe über MCP, Spieler laden Inhalte aus einem Release. Statischer Altbestand unter `data/themes/`. [Release-Schnitt](decisions/030-release-schnitt.md) |
| Authoring-Toolkit | Autorenablauf, Client-Anleitung, Welt-Bauprompt, Medienvorgaben und versionierte MCP-Schemata unter [`data/_authoring/`](../data/_authoring/README.md). |
| Savegame | Datenbank-Eintrag je Profil und Welt, der nur Content-IDs referenziert (aktive Episode, aktiver Node, abgeschlossene Events, besessene Sammelkarten, ab ADR-031 auch Welt-Fortschritt mit Basis und Wirtschaft) — nie Content selbst. Trägt eine Spielstandrevision. |
| Nutzer (Account) | Ein vom Betreiber angelegtes Konto in `users` mit Anmeldename, Passwort und optionaler E-Mail. Das Konto ist Eigentümer seiner Welten und hat genau ein aktives Spielerprofil ([ADR-046](decisions/046-ein-nutzer-ist-ein-spieler.md)). |
| Rolle | Was ein Konto grundsätzlich darf: Betreiber, Autor oder Spieler. Autor und Spieler stehen in `users.role`, neue Konten sind Spieler ([ADR-054](decisions/054-drei-rollen-und-alles-per-mcp.md)). Abgrenzung: Owner und Contributor gelten je Welt. |
| Betreiber | Konto, dessen Nummer in `OPERATOR_USER_IDS` steht. Verwaltet Nutzer, Leitfäden und Meldungen und hat alle Rechte. Lässt sich weder sperren noch löschen noch in der Rolle ändern. |
| Autor | Konto, das eigene Welten und Spielkonzepte anlegt und Apps per MCP verbindet. Der Betreiber kann einzelne Rechte abschalten. |
| Spieler | Konto, das spielt und das eigene Profil ändert. Keine MCP-Verbindung, keine Spielkonzepte, keine Leitfäden. |
| Sitzung | Die laufende Anmeldung eines Geräts über das Cookie `qst_session` mit einem signierten Token, 30 Tage gültig. Sie weist den Nutzer für `/api/` und `/content/` aus. Die Auslieferung prüft zusätzlich die Berechtigung für Welt und Release. MCP nutzt eine eigene Anmeldung ([ADR-029](decisions/029-geschuetzte-auslieferung.md)). |
| Spielerprofil | Anzeigename, Bild und interne Nummer des Spielers in `player_profiles`. Spielstände, Statistik und Erfolge hängen an dieser Nummer. Beim Fortsetzen kommen Stufe, letzter Ort und zuletzt gespielte Welt aus dem Spielstand ([ADR-031](decisions/031-spielstandrevisionen.md)). |
| Planetenkarte, Etappenkarte, Ortskarte | Abgelöste Namen für Galaxie, Kapitelauswahl und Kapitelpfad. Die Content-Felder heißen weiter `arc_overview` und `maps[]`. |
| Sammelkarte | Ein fertiges Kartenbild (63 × 88 mm, 630 × 880 px), das ein `reward`-Event freischaltet. Die Engine erzeugt keine Karten, sie liefert sie aus. |
| Trophäenhalle | Der Bildschirm, auf dem ein Spieler seine Sammelkarten sieht — gruppiert nach Set, mit Filter, Detailansicht und Druckauswahl. |
| Set | Gruppierungsschlüssel der Sammelkarten innerhalb einer Welt (z.B. "Etappe 2 · East Blue"). Bestimmt, wie die Trophäenhalle sortiert. |
| Seltenheit / Rarity | Wertstufe einer Sammelkarte: `haeufig`, `selten`, `legendaer`. Geschlossene Wertemenge, steuert nur die Farbgebung. |
| Druckbogen | Die druckbare DIN-A4-Seite mit 3×3 ausgewählten Sammelkarten in Originalgröße, optional mit Schnittmarken. |
| Vorlesemodus | Der Modus "Bilder & Vorlesen" (`mode: 'listen'` im `NarrationService`) für Spieler, die noch nicht lesen: kurze Textfassung, Bildantworten im Quiz, automatische Sprachausgabe. Gegenstück: "Selbst lesen" (`mode: 'read'`). Optionale Fähigkeit, keine Produktvorgabe. |
| Wort-Bild-Paare (`word_match`) | Die Aufgabe, die Lesen misst statt Wissen: drei bis vier Bilder und ebenso viele Wortkarten, der Spieler legt zusammen, was zusammengehört. Jedes Wort muss gelesen werden, und keins wird vorgelesen — auch im Vorlesemodus nicht. Der Stern hängt an der ganzen Aufgabe: ein einziger Fehlgriff kostet ihn. |
| Memory (`memory`) | Drei bis acht Paare durch Aufdecken finden. Ein Fehlgriff zählt, wenn der Partner der zuerst aufgedeckten Karte schon einmal offen lag. |
| Lichterfolge (`light_sequence`) | Leuchtende Signale nachtippen (`repeat`) oder ein Muster auf leeren Plätzen fortsetzen (`continue`). |
| Bildstil (`art_style`) | Pflichtfeld jeder Welt in `world_config.json`: ein englischer Satz, der **wörtlich** in jeden Bild-Prompt dieser Welt kopiert wird. Er ist der Grund, warum 52 Bilder aus vier Läufen wie ein Satz aussehen — nicht Geschmack, sondern die einzige Klammer über Modelle und Sitzungen hinweg. Bleibt Pflicht für Welten aus MCP; wird später zum Stilprofil. |
| Familienzeile | Der Satz mit den festen Merkmalen einer Gebäudeart (Dach, Wand, Tür, ein wiederkehrendes Ding), der wörtlich in jedem Bildauftrag aller Stufen steht, damit Stufe 3 als dasselbe Haus erkennbar bleibt (`data/_authoring/image-prompts/CITY.md`). |
| Bestellliste | Die vollständige Aufzählung aller Bilddateien einer Welt (Zielpfad, Maß, Format, Motiv), bevor das erste erzeugt wird. Sie ist der Zähler beim Abarbeiten und der Grund, warum „rund 25 Bilder" bei `pokemon_lesen` in Wahrheit 52 waren. |
| Design-Token | Ein benannter Gestaltungswert (Farbe, Abstand, Radius, Schatten) aus `docs/design/`. Einzige Quelle für das Aussehen — keine Hardcodes in Komponenten. |
| Fortschritt | Der gespeicherte Stand, welche Episoden ein Profil abgeschlossen hat — seit Meilenstein 4 im Spielstand des Profils (`ProgressService` über `SavegameService`, ADR-009); bis dahin lag er im Browser-Speicher (ADR-006). Abgrenzung: der **angefangene Lauf** ist die eine unterbrochene Episode mittendrin (`RunStoreService`) — kein Fortschritt im Sinn dieser Zeile, sondern ein Zwischenstand, der beim Durchspielen oder „Von vorn anfangen" wieder verschwindet. Er liegt seit Meilenstein 4 ebenfalls im Spielstand, als `run`-Feld der jeweiligen Welt. |
| Sterne | Bewertung einer geschafften Episode (0–3), Teil von `EpisodeProgress`, auf dem Bildschirm als Trophäen gezeigt. Formel (`services/star.rules.ts`): Anteil der beim ersten Versuch richtig gelösten bewerteten Events — alle richtig = 3, mindestens die Hälfte = 2, darunter = 1; eine Episode ohne bewertetes Event bleibt ohne Sternwertung. Alle Tore eines Kletterlevels zählen zusammen als eine Aufgabe. Im **Fundmodus** (`star_mode: "finds"`, eine Mission mit genau einem Kletterlevel) gibt es stattdessen einen Stern für die Tür und je einen für zwei Knöpfe, über mehrere Läufe zusammengezählt. Ein zweiter, schlechterer Durchlauf verschlechtert das gespeicherte Ergebnis nicht. |
| Sammelziel | Das eine Sammelstück, das eine Mission sicher hergibt (Karte, Medaille oder Erfolg, `collectible`). Leiste und Sammlung nennen es, solange es fehlt. |
| Folge | Bis zu 24 Figurenbilder mit Anzeigedauer, Schlussbild, Geräusch und Beschreibung, im Content als `animation`. Mehrere Missionen dürfen dieselbe nutzen. |
| Feier | Die Folge, die nach einem Abschluss einmal neben Auszeichnung oder Ergebnis läuft. Vorrang: Gebiet abgeschlossen, erster Abschluss, neuer Bestwert, Wiederholung. Sie bucht nichts. |
| Entdeckung | Easter Egg: ein Motiv als Abzweig am Kapitelpfad, das nach dem Abschluss seiner Mission eine kleine Szene öffnet. Beliebig oft ansehbar, ohne Wirkung auf den Spielstand. |
| Etappen-Zustand | `geschafft`/`aktuell`/`gesperrt` (`ProgressState`) — Ergebnis der reinen Freischaltregeln in `progress.rules.ts`, gilt gleichermaßen für Orte und Etappen. |
| Statistik | Vier Zahlen pro Welt und Profil, die über **alle** Läufe hinweg wachsen (geschaffte Aufgaben, richtige/falsche Antworten, Spielzeit) — Tabelle `statistics`, addiert statt gesetzt. Abgrenzung zum **Lauf**: `EpisodeRun` zählt nur den gerade gespielten Durchgang, die Statistik ist die dauerhafte Summe daraus. Ein `run_id`-Feld schützt gegen Doppelzählung, falls derselbe abgeschlossene Lauf nach totem Server ein zweites Mal ankommt. |
| Erfolg / Achievement | Zwei Hälften: die **Definition** (Titel, Bild, Bedingung) ist Content, steht in `world_config.json` → `achievements[]` und ist für alle Spieler gleich. Das **Erreichen** (wer welchen Schlüssel wann bekam) ist Spielstand, liegt in der Tabelle `player_achievements` und unterscheidet sich pro Profil. Die Bedingung wertet ausschließlich `achievement.rules.ts` im Frontend aus — das Backend kennt keinen Bedingungstyp ([ADR-010](decisions/010-erfolge-im-content.md)). |

## Abgelöste Begriffe

Seit dem Architekturschnitt am 14.08.2026 ([ADR-004](decisions/004-event-engine.md)) nicht mehr verwenden — weder im Code noch in Docs, Commits oder Tickets:

| Alt | Neu |
|---|---|
| Minispiel | Gameplay-Event, kurz Event |
| Minispiel-System / Minigame Engine | Event Engine |
| Minigame Component | Event-Komponente |
| Minigame Loader | Event Loader |
| `game_type` | `type` (Feld im Event) |
| `minigame_id` | `event_id` |
| `minigame_event` / `minigame_ref` | Eintrag in `events[]` mit `config.ref` |
| `dialogue_sequence` | `dialog`-Event mit `config.lines` |
| `reward_card_id` (Episodenfeld) | `reward`-Event mit `config.card_id` |
| Ordner `minigames/` | Ordner `events/` |
| Spalte `minigames_completed` | Spalte `events_completed` (Migration 008) |

Ausnahme: `docs/archive/` beschreibt bewusst den alten Stand und wird nicht nachgezogen.
