# Phase 3 – Entwürfe atomar bearbeiten

## Kontext

[Vertrag und Reihenfolge](README.md) · backend/src/Authoring/, Migrations/sql unter backend/src, Masterplan § 5 und ADR-028/030. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Zwei unterschiedliche Änderungen derselben Revision ergeben genau einen Erfolg. Wiederholung desselben Auftrags liefert dieselben IDs. Eine ungültige zweite Operation hinterlässt weder erste Änderung noch Revisionssprung.

## Umsetzung

- [x] Transportfreie PHP-Anwendungsdienste für Anlage, Lesen und Mutation schreiben. Neue Entwürfe reservieren Welt-ID und Besitzer ohne Katalogeintrag. Bestehende eigene Welt aus exakt bezeichnetem Release kopieren. Änderungen nur im offenen Entwurf zulassen.
- [x] Einzeländerungen als Batch mit einer Operation ausführen. In einer Transaktion Rechte, Wiederholung, Revision und Schema prüfen, alle Operationen auf den Zielstand anwenden, Revision einmal erhöhen und Antwort speichern. Bei Fehler vollständig zurückrollen. Vorwärtsverweise als offene Befunde bis zur Vollprüfung führen.
- [x] Sortierte, nach Zugriff gefilterte Listen und Objektabfragen mit Referenzen implementieren. Gegen Basis oder leeren Stand vergleichen, hinzugefügte, geänderte und entfallene IDs sowie Risiken für gespeicherte IDs melden. Aufrufbeispiele ohne MCP dokumentieren.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**Nachweis auf MySQL 8.4.9.** Separate temporäre Instanz mit Tabelle users und Migrationen 014–024, nach der Probe beendet. Zwei PHP-Prozesse warteten auf dieselbe Entwurfszeile mit Revision 1. Einer schrieb Revision 2, der andere erhielt revision_conflict mit aktuellem Stand 2. Die Wiederholung der ersten Änderung mit Basis 0 lieferte dieselbe Gebiets-ID. Ein abweichender Auftrag mit demselben Schlüssel ergab key_reused. Eine ungültige zweite Operation scheiterte an /operations/1/definition/active_map_id. Danach war der Vergleich auf Revision 0 leer.

**Weitere Befunde.** Die Reservierung war in der eigenen Liste sichtbar und ergab null spielbare Welten. Die Gebiets-ID entsprach dem lokalen Verweis. Die Kopie des bezeichneten Release hatte keine Änderungen gegenüber der Basis. Offene Missionsverweise blieben sichtbar. Der geschlossene Entwurf verweigerte auch die Wiederholung. Alle 16 Katalogbeispiele bestanden die PHP-Prüfung, alle Dateien im Authoring-Verzeichnis die Syntaxprüfung.

### Aufruf ohne MCP

Im lokalen PHP-CLI-Kontext nach Composer-Autoload und Konfiguration der isolierten Datenbank. Die Anmeldung erhält die Zugangsdaten aus dem aufrufenden Prozess. Für eine Kopie statt der Neuanlage `$drafts->begin('Fortsetzung', $worldId, $releaseId)` verwenden.

```php
use App\Authoring\Access;
use App\Authoring\DraftReader;
use App\Authoring\Drafts;
use App\Mcp\ContentSchemaCatalog;

$access = Access::cli($email, $password);
$drafts = new Drafts($access);
$reader = new DraftReader($access);
$start = $drafts->begin('Erster Hafen');
$id = $start['draft_id'];
$world = $start['world_id'];
$example = static fn (string $kind) => json_decode(
    json_encode(ContentSchemaCatalog::describe($kind, 1)['examples'][0], JSON_THROW_ON_ERROR),
    true, flags: JSON_THROW_ON_ERROR,
);
$definition = $example('world');
unset($definition['theme_id']);
$definition['slug'] = 'hafen';
$definition['maps'][0]['id'] = $definition['arc_overview']['stages'][0]['map_id'] = '@dock';
$area = $example('area');
unset($area['id']);
$result = $drafts->apply($id, 0, 'hafen-1', [
    ['op' => 'create_world', 'definition' => $definition],
    ['op' => 'upsert_area', 'local_id' => '@dock', 'definition' => $area],
]);
$context = ['draft_id' => $id];
$page = $reader->content($world, $context, 'area');
$item = $reader->get($world, $context, 'area', $result['local_ids']['@dock']);
$area = $item['definition'];
$area['name'] = 'Pier';
$drafts->change($id, 1, 'hafen-2', ['op' => 'upsert_area', 'definition' => $area]);
$diff = $reader->diff($id, 2);
```

**Vertrag.** Bei Neuanlage die Objekt-ID weglassen, bei Änderung die zurückgegebene ID im Schemafeld verwenden. Für Dialog, Belohnung und Fangspiel ohne eigenes ID-Feld dient object_id in der Eingabe. Kartenstapel, Galaxieeintrag und Übersicht haben die Welt-ID. Der optionale slug gehört zur Reservierung und wird vor der Schemaprüfung aus der Weltdefinition entnommen. Ein identischer Auftrag umfasst Basisrevision und dieselbe geordnete Eingabe einschließlich Feldreihenfolge. Listen liefern bis zu 50 Einträge. Der Filter für Inhalte sucht Teilstrings der ID. Die Weltliste unterstützt own und playable sowie die Suche im Slug.

**Grenzen.** Der Validator deckt die verwendeten Schlüsselwörter des lokalen v1-Katalogs ab. Phase 4 prüft Medien, eingebettete Karten gegenüber Gebietsobjekten und fachliche Querverweise vollständig. Der Vergleich markiert vorsorglich alle geänderten und entfernten Objekte als Spielstandrisiko. Es gibt keinen Löschbefehl im M1-Werkzeugvertrag. Phase 6 muss beim Import die unveränderlichen release_objects mit den Weltobjekt-IDs befüllen. Migration 024 bewahrt die Variantenreihenfolge neuer Definitionen als JSON-geprüften Text. Bereits durch MySQL umsortierte Schlüssel lassen sich damit nicht rekonstruieren.
