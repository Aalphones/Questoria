# ADR-030 — Welten werden als unveränderliche Releases mit atomarem Zeiger ausgeliefert

**Datum:** 15.12.2026 · **Status:** angenommen

**Vorgänger:** ergänzt [ADR-005](005-content-auslieferung-ab-meilenstein-2.md) (Content-Endpunkte, Upload per `deploy.cmd content`) und [ADR-007](007-ausgelagerte-events-ueber-die-schnittstelle.md) (ausgelagerte Events über dieselbe Schnittstelle). Für Welten löst es `deploy.cmd content` ab; der Code-Deploy bleibt. Quelle: Masterplan §§ 5.6, 5.7.

## Kontext

Bisher war eine Welt ein Ordner unter `data/themes/`, den `deploy.cmd content` per Abgleich auf den Server spiegelte; die Galaxie las ihre Welten aus `data/main_hub.json` (`ContentService::themes()`, Route `GET /api/content/themes`). Ein Abgleich überschreibt Dateien einzeln: Wer während des Uploads spielt, kann einen Mischstand aus alter und neuer Welt laden, und es gibt keinen Weg zurück außer einem erneuten Upload des alten Stands. Mit Welten aus MCP (ADR-027) und mehreren Creatorn (ADR-028) kommt Content nicht mehr vom Rechner des Betreibers, sondern aus Entwürfen in der Datenbank.

Bereits erledigt am 15.12.2026: Drive-Ablage und Verknüpfungen gelöscht, `data/themes/` weg, Pokémon aus `data/main_hub.json` ausgetragen. Nur die Profil-Avatare bleiben in Drive (`data/avatars/`), weil das Repo öffentlich ist.

## Betrachtete Optionen

1. **Welten weiter als veränderliche Dateien, Upload per Abgleich, nur über MCP statt `deploy.cmd`.** Behält Mischstände während eines Uploads und hat keinen Rollback. Verworfen.
2. **Content direkt aus den Entwurfstabellen ausliefern („live editieren“).** Kein Release-Schritt, aber jede gespeicherte Änderung wäre sofort beim Spieler, auch halbfertige. Widerspricht Masterplan § 0 Nr. 6 (nur validierte Releases werden aktiv). Verworfen.
3. **Unveränderliche Releases mit Manifest, ein atomarer Zeiger je Welt auf den aktiven Release.** Gewählt.

## Entscheidung

**Ein Release ändert sich nie.** Jede Veröffentlichung erzeugt einen neuen Release mit Manifest: `release_id`, `world_id`, `schema_version`, `minimum_engine_version`, Content-Hashes, Asset-Hashes, Vorgänger-Release, Autor, Zeitpunkt (bei Beiträgen zusätzlich angenommene Beiträge und Credits, ADR-028). Erst wenn alle Dateien vollständig und geprüft im Release liegen, wird er sichtbar.

**Ein Zeiger je Welt.** Die Welt zeigt in MySQL auf genau einen aktiven Release. Veröffentlichen und Rollback setzen nur diesen Zeiger um — eine Änderung, kein Kopieren. Rollback ist das Zurücksetzen auf einen früheren Release derselben Welt.

**Cache-Schlüssel enthält die Release-ID.** Adressen für Content und Assets tragen die Release-ID, `ContentService` im Frontend nimmt sie in seinen Cache-Schlüssel auf. Es gibt keine unsichtbaren Mischstände aus gestern und heute.

**Laufende Missionen bleiben an ihren Release gebunden.** Ein Spieler wechselt erst an einem sicheren Punkt (Rückkehr zur Karte oder Basis) auf einen neuen Release. Releases, auf die noch Spielstände verweisen, werden nicht gelöscht.

**Geändert am 27.12.2026:** Ein angefangener Lauf hält die Welt nicht mehr auf dem alten Release fest — ein liegengelassener Lauf hatte neue Level dauerhaft verdeckt. Am sicheren Punkt wechselt der Spielstand. Ist die Mission des Laufs im neuen Release unverändert, geht der Lauf mit; sonst verfällt er und die Mission beginnt von vorn. Geschaffte Missionen, Medaillen, Inventar und Stadt bleiben. Offene, noch nicht gesicherte Züge und unverträgliche Kataloge verhindern den Wechsel weiterhin.

**Weltkatalog aus der Datenbank.** Die Galaxie liest ihre Welten künftig aus dem Weltkatalog in MySQL (aktive Releases, gefiltert nach Zugriff, ADR-029), nicht aus einer ausgelieferten Datei.

**`deploy.cmd content` ist für Welten abgelöst.** Der Code-Deploy (`deploy.cmd backend`, `deploy.cmd frontend`) bleibt unverändert.

## Konsequenzen

- **Rückbau ab M1:** `data/main_hub.json` und `data/hub/` samt Lesestelle (`backend/src/Services/ContentService.php`, Route `GET /api/content/themes`) und das Ziel `content` in `deploy.cmd` — auch der Teil, den `deploy.cmd` ohne Angabe mitlaufen lässt. Vorher brauchen die Avatare einen eigenen Auslieferungsweg (ADR-029).
- Die übrigen Content-Routen aus ADR-005 und ADR-007 (Welt, Episode, ausgelagertes Event) bleiben als Form erhalten, bekommen aber den Release-Bezug und die Zugriffsprüfung aus ADR-029. Es kommt weiterhin keine Route pro Eventtyp dazu.
- Freigegebene Releases liegen außerhalb des ausgelieferten Bereichs und werden nur über die Weiche abgerufen; Entwürfe liegen getrennt davon (ADR-027).
- Ein Rollback entfernt keine Gegenstände oder Baupläne, die ein Spieler rechtmäßig erworben hat; inkompatible Definitionen brauchen vorab eine Migration (Masterplan § 5.7).
- Phase 6 von M0 prüft auf Strato, ob ein atomarer Zeigerwechsel und Staging außerhalb des Webroots mit den Mitteln des Shared Hostings gehen.
- **Rückweg:** Ein Release ist ein vollständiger Satz Dateien mit Manifest. Fällt der Release-Mechanismus aus, lässt sich der aktive Release als Ordner exportieren und wie früher als statischer Content ausliefern — ohne Rollback und ohne Mehrnutzer-Zugriff.
