# Phase 6 – Teilen, Community und Galaxie-Suche

## Kontext

[Kontrakt](README.md) · ADR-025 (endlose Galaxiekarte), ADR-028, ADR-029 · Masterplan § 3.4 („Community-Zugriff“), § 5.8 (Sichtbarkeit getrennt vom Veröffentlichungsstatus) · `backend/src/Authoring/Access.php` (`visibleRelease`), `backend/src/Services/ContentService.php` (`themes`), `backend/src/Authoring/Releases.php` (Phase 2), `backend/src/Migrations/sql/014_worlds.sql`, `015_world_grants.sql` · Frontend: `features/main-hub/main-hub.ts` (`galaxyWorlds`, Panel), `ui/galaxy-canvas/galaxy-world.ts` (`placeInstalledWorlds` setzt Welt `n` der Liste auf eine Goldwinkel-Spirale), `galaxy-canvas.ts`, `services/content.service.ts`, `models/` (Typ `InstalledTheme`), `docs/conventions/angular.md`, `css.md`, Design-Tokens unter `docs/design/`.

Chesterton: `placeInstalledWorlds(count)` setzt Planeten nach ihrer Position in der Liste. Das war richtig, solange die Liste nur eigene Welten enthielt und sich selten änderte. Mit Community-Welten und Filtern würde jeder Sichtbarkeitswechsel fremder Welten die eigenen Planeten verschieben. Deshalb bekommt jede Welt einen festen Platz.

## Akzeptanzkriterien

- A teilt eine private Welt mit C per Benutzername. C sieht und spielt sie, B nicht. Nach `revoke_world_share` liefert jede neue Anfrage von C an Katalog, Content und Medien 404, auch mit bekannter Adresse. `leave_shared_world` entfernt die Welt aus Cs Galaxie.
- A schaltet die Welt mit `set_world_visibility` auf `community`. B und C finden sie in der Galaxie unter „Community“ und über die Suche nach dem Titel. Widerruf von Cs privater Freigabe ändert daran nichts. Zurück auf `private` nimmt sie aus dem Katalog und sperrt neue Anfragen von B.
- Ein Token ohne `community:publish` bzw. ohne `world:share` bekommt `NOT_AUTHORIZED`. Nur der Owner sieht `list_world_shares`. B sieht nie Entwürfe, private Assets oder Freigabelisten von A.
- Planeten bleiben an ihrem Platz, wenn Welten hinzukommen, verschwinden oder gefiltert werden. Filter „Alle / Meine / Geteilt / Community“ und Suche funktionieren mit Tastatur, jedes Bedienelement hat ein sichtbares Label oder eine Erklärung per ?-Symbol.

## Umsetzung

- [ ] Migration `031_sharing.sql`: `worlds` `visibility ENUM('private','community') NOT NULL DEFAULT 'private'`, `galaxy_slot INT UNSIGNED NULL UNIQUE`, `community_since DATETIME NULL`. `world_grants` um `created_at DATETIME DEFAULT CURRENT_TIMESTAMP`, `revoked_at DATETIME NULL` ergänzen. Bestehende aktive Welten bekommen `galaxy_slot` in der Reihenfolge ihrer `world_id`.
- [ ] `Releases::activate`: Bei der ersten Aktivierung einer Welt `galaxy_slot = (SELECT COALESCE(MAX(galaxy_slot), -1) + 1 FROM worlds)` in derselben Transaktion mit `FOR UPDATE` setzen. Ein Slot wird nie neu vergeben.
- [ ] `Access::visibleRelease`: Zugriff, wenn Owner, aktiver `play`-Grant oder `visibility = 'community'`. Die Bedingung `w.visibility = 'private'` aus M1 entfällt. Gesperrte (`blocked`) und zurückgezogene Welten bleiben für alle außer dem Owner unsichtbar.
- [ ] Werkzeuge: `get_world_access(world_id)` (Scope `content:read`: eigene Rolle, Sichtbarkeit; für den Owner zusätzlich Zahl der Freigaben). `share_world(world_id, username, idempotency_key)` (Scope `world:share`, nur Owner, Ziel per `users.username`, unbekannt → `not_found`, sich selbst → Fehler). `list_world_shares(world_id, cursor?)` (Scope `world:share`, nur Owner: Benutzername, seit). `revoke_world_share(world_id, username)` (Scope `world:share:revoke`, nur Owner). `leave_shared_world(world_id)` (Scope `content:read`, eigener Grant). `set_world_visibility(world_id, expected_policy_revision, visibility, confirm_title)` (Scope `community:publish`, nur Owner, `confirm_title` muss dem Titel der aktiven Release-Welt gleichen, erhöht `policy_revision`). Alle schreiben `audit_log`.
- [ ] `list_worlds` (M1) um Filter `community` und `shared` erweitern.
- [ ] `ContentService::themes`: Die Katalogabfrage um `OR w.visibility = 'community'` erweitern (Zugriff entscheidet weiter `Access::play`). Parameter `scope` (`all`, `own`, `shared`, `community`, Vorgabe `all`), `q` (Teilstring im Titel aus `galaxy_entry` bzw. Welt, höchstens 60 Zeichen), `cursor`, Seitengröße 50, sortiert nach `galaxy_slot`. Je Eintrag zusätzlich `galaxy_slot`, `visibility`, `owner_name` und `relation` (`own`, `shared`, `community`). Antwort `{installed_themes, next_cursor}`. Cursor an Account, Filter und Suche binden wie `DraftReader::page`.
- [ ] Frontend `content.service.ts`: Katalog seitenweise laden, bis `next_cursor` leer ist (höchstens zehn Seiten). `InstalledTheme` um die neuen Felder ergänzen.
- [ ] `galaxy-world.ts`: `placeInstalledWorlds(slots: readonly number[])` nimmt die Slots statt einer Anzahl; Position = Spiralpunkt mit Index `slot`. Aufrufer in `galaxy-canvas.ts` anpassen. Der Zwischenspeicher der Bereiche wird weiterhin verworfen, wenn sich die Liste ändert.
- [ ] `main-hub`: Filterleiste mit vier Chips und Suchfeld im Weltpanel (Design-Tokens, kein neues Farbschema). Gefilterte Welten werden ausgeblendet, ihre Plätze bleiben leer. Community-Welten zeigen „von <owner_name>“. Leerzustand je Filter mit einem Satz. ?-Symbol erklärt „Community: für alle angemeldeten Konten sichtbar“.
- [ ] `Scopes::REMOTE` um `world:share`, `world:share:revoke`, `community:publish` erweitern.
- [ ] Deploy backend und frontend. Proben aus den Akzeptanzkriterien mit A, B, C (`tools/m2/probes/`), Galaxie im Browser mit Screenshots vor und nach einem Sichtbarkeitswechsel (Planetenplätze gleich).
- [ ] Doku: `docs/code-map.md`, `data/_authoring/README.md` (Teilen, Sichtbarkeit), ADR-025 Nachtrag „Platz je Welt statt Listenindex“. Phasenstand in README und `STATE.md`.

## Report-Back
