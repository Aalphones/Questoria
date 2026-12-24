# Phase 1 · Kontext, Datenpools und sichere Referenzen

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../../conventions/) · [ADR-031](../../../decisions/031-spielstandrevisionen.md). Vor dem ersten Eingriff den dann aktuellen M3-Stand gegen `frontend/src/app/models/{content,game-state,savegame}.types.ts`, `features/episode/`, `services/{variation,run-store.service,savegame.service}.ts`, `backend/src/Authoring/`, `Mcp/ContentSchemaCatalog.php` und `Validators/SavegameValidator.php` abgleichen. Stand 18.12.2026 nutzt der Katalog v1, der Spielstand v2. `RunStoreService` überträgt Episoden-ID, Index, Zähler und Seed. `EpisodeRun.runId` entsteht je Instanz. Vor Wiederaufnahme die dauerhafte Laufkennung aus M3 verifizieren.

## Umsetzung

- [x] Architekturentscheidungen zum Datenfluss, Versionswechsel, Speichervertrag und zur serverseitigen Vertrauensgrenze als ADR dokumentieren. Vorhandene Varianten mit Pool oder Zahlenvorlage in resolve-event-config.ts erhalten. Neue Syntax eindeutig versionieren. Bestehende Literaltexte und Platzhalter unverändert lassen.
- [x] Einen je Welt und Revision wiederverwendbaren data_pool mit eindeutiger ID je Element, getrenntem Wert und optionalem Label, Tags, Gewicht (Standard 1), Bild-, Tonreferenz und strukturierten Metadaten definieren. IDs und Medien im erlaubten Entwurf bzw. Release prüfen. Pool einmal je Version über die geschützte Content-Auslieferung laden und teilen.
- [x] Eigene Datentypen für JSON-Werte einschließlich null, Listen, Objekte und gekennzeichnete Content- und Asset-Referenzen definieren. Nur deklarierte Ausgaben in round oder mission beschreiben. Vollreferenzen typgetreu einsetzen, eingebettet nur Text, endliche Zahlen und Boolesche Werte formatiert zulassen. Fehlend und null unterscheiden.
- [x] Nur eigene freigegebene Felder und gültige Listenindizes lesen. Gefährliche Schlüssel wie __proto__, constructor und prototype auf jeder Ebene sperren. Keine Ausdrücke, Auswertung von Code, zweite Expansion oder Zugriffe auf Benutzer- und Laufzeitobjekte. Datenvolumen und Tiefe gegen Plattformgrenzen prüfen.
- [x] Statische Pfad-, Typ-, Reihenfolge- und Rechteprüfung in DraftGraph und DefinitionSchema beginnen. Schema, Beispieldaten und Autorendokumentation gemeinsam versionieren.

## Abnahmekriterien

- [x] Zwei Missionen nutzen denselben Pool ohne Kopie. Fremde Referenzen, doppelte IDs, falsche Medien und nicht definierte oder zu früh gelesene Werte werden mit Pfad und Lösung abgewiesen.
- [x] Listen, Zahlen, null und Referenzen behalten ihren Typ. Eingesetzter Text mit Platzhaltern wird nicht erneut ausgewertet. Alte Varianten und Spielstände laden unverändert.

## Report-Back

**Status** complete · 21.12.2026 · ausschließlich lokal. [ADR-038](../../../decisions/038-datenpools-und-dynamische-felder.md) und [Feldvertrag](../../../../data/_authoring/JSON_SCHEMA_REFERENCE.md#datenpools-und-dynamische-felder).

**Umfang**

- Neue Art `data_pool` in Katalog v2, Mission mit `data_pool_ids`, typisierte `outputs` je Schritt und `$bind` in Dialogtexten. V1 ist unverändert. Geschützte Leseroute für Release und Vorschau, im Browser je Release und Sitzung ein Abruf.
- Noch kein Eventtyp erzeugt Ausgaben. `outputs` wird deshalb nach allen Flussprüfungen mit `unsupported_output` blockiert, und die Auflösung ist im Browser noch nicht in den Eventablauf eingehängt. Beides gehört zu Phase 2 des Teilplans.

**Belege**

- Isoliertes MySQL auf Loopback mit 37 Migrationen, eigener Ablage und einer Kopie des Backends, in der nur der erlaubte Datenbankport angepasst war. MCP-Registry direkt in PHP mit lokalen Rechten aufgerufen. 20 Beispiele für v1 und 40 für v2 gültig.
- **Gemeinsamer Pool:** Zwei Missionen nennen denselben Pool, angelegt in einem `apply_changes` mit Aliasen, Vollprüfung ohne Blocker. Im Release steht er genau einmal, Welt- und Episodenantwort enthalten keine Kopie. Der Browserdienst lud ihn für beide Missionen mit einem Abruf und lieferte dieselbe Instanz. Neues Release und neue Sitzung laden neu, ein Fehlschlag wird nicht behalten.
- **Abweisungen mit Pfad und Abhilfe:** doppelte Element-ID und doppelter Tag, fehlender Wert, gesperrte Schlüssel, leeres Objekt, unbekannte Kennzeichnung, unbekannter Alias, Gewicht 0, zu große Zahl, neun Ebenen und mehr als 128 KiB beim Schreiben. Medien einer zweiten Welt und falsche Rolle als `invalid_asset`, fehlende Karte, Gegenstand und Pool, dazu `undefined_value`, `premature_read` für spätere und eigene Schritte, `type_mismatch`, `index_out_of_bounds`, `duplicate_output`, `invalid_reference`, `unsupported_binding` und `unsupported_output` in der Vollprüfung.
- **Typerhalt:** 3, 2,5, `null`, eine gemischte Liste und Verweise kamen über `get_content`, Vorschau und Release unverändert zurück. Freie Schlüssel wie `card_id` ergaben keinen Scheinverweis. Im Browsercode blieben Vollreferenzen typgetreu, eingesetztes `${round.x}` wurde nicht erneut ausgewertet, Literale mit `${…}` und `{zahl}` blieben unverändert, geerbte und gesperrte Schlüssel sowie Kreisbezüge wurden abgewiesen. Grenzen acht Ebenen und 32 KiB geprüft.
- **Zugriff:** Über den lokalen PHP-Server antwortete die Route ohne Sitzung mit 401, dem Eigentümer mit 200 und `private, no-store`, einem fremden Konto und einem unbekannten Pool mit 404, ohne `release_id` mit 400. Der Arbeitsname fehlt in der Antwort. Vorschau und Release sind gleich.
- **Bestand:** Die umgebaute Verweissuche lieferte an 58 Beispielobjekten beider Kataloge dieselben 62 Verweise wie zuvor. Varianten der v1-Beispiele für sechs Eventtypen lösen weiter auf. Code und Format des Spielstands sind nicht geändert, alte Stände wurden deshalb nicht gesondert geladen.
- `tools/check.ps1` mit PHP-Syntax, PHP-Stil, Angular-Lint und Build erfolgreich. Kein Push oder Deploy. Nicht geprüft sind ein echter Browserlauf und ein MCP-Client über das Netzwerk.
