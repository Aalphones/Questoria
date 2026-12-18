# Phase 1 · Kontext, Datenpools und sichere Referenzen

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../conventions/) · [ADR-031](../../decisions/031-spielstandrevisionen.md). Vor dem ersten Eingriff den dann aktuellen M3-Stand gegen `frontend/src/app/models/{content,game-state,savegame}.types.ts`, `features/episode/`, `services/{variation,run-store.service,savegame.service}.ts`, `backend/src/Authoring/`, `Mcp/ContentSchemaCatalog.php` und `Validators/SavegameValidator.php` abgleichen. Stand 18.12.2026 nutzt der Katalog v1, der Spielstand v2. `RunStoreService` überträgt Episoden-ID, Index, Zähler und Seed. `EpisodeRun.runId` entsteht je Instanz. Vor Wiederaufnahme die dauerhafte Laufkennung aus M3 verifizieren.

## Umsetzung

- [ ] Architekturentscheidungen zum Datenfluss, Versionswechsel, Speichervertrag und zur serverseitigen Vertrauensgrenze als ADR dokumentieren. Vorhandene Varianten mit Pool oder Zahlenvorlage in resolve-event-config.ts erhalten. Neue Syntax eindeutig versionieren. Bestehende Literaltexte und Platzhalter unverändert lassen.
- [ ] Einen je Welt und Revision wiederverwendbaren data_pool mit eindeutiger ID je Element, getrenntem Wert und optionalem Label, Tags, Gewicht (Standard 1), Bild-, Tonreferenz und strukturierten Metadaten definieren. IDs und Medien im erlaubten Entwurf bzw. Release prüfen. Pool einmal je Version über die geschützte Content-Auslieferung laden und teilen.
- [ ] Eigene Datentypen für JSON-Werte einschließlich null, Listen, Objekte und gekennzeichnete Content- und Asset-Referenzen definieren. Nur deklarierte Ausgaben in round oder mission beschreiben. Vollreferenzen typgetreu einsetzen, eingebettet nur Text, endliche Zahlen und Boolesche Werte formatiert zulassen. Fehlend und null unterscheiden.
- [ ] Nur eigene freigegebene Felder und gültige Listenindizes lesen. Gefährliche Schlüssel wie __proto__, constructor und prototype auf jeder Ebene sperren. Keine Ausdrücke, Auswertung von Code, zweite Expansion oder Zugriffe auf Benutzer- und Laufzeitobjekte. Datenvolumen und Tiefe gegen Plattformgrenzen prüfen.
- [ ] Statische Pfad-, Typ-, Reihenfolge- und Rechteprüfung in DraftGraph und DefinitionSchema beginnen. Schema, Beispieldaten und Autorendokumentation gemeinsam versionieren.

## Abnahmekriterien

- [ ] Zwei Missionen nutzen denselben Pool ohne Kopie. Fremde Referenzen, doppelte IDs, falsche Medien und nicht definierte oder zu früh gelesene Werte werden mit Pfad und Lösung abgewiesen.
- [ ] Listen, Zahlen, null und Referenzen behalten ihren Typ. Eingesetzter Text mit Platzhaltern wird nicht erneut ausgewertet. Alte Varianten und Spielstände laden unverändert.

## Report-Back
