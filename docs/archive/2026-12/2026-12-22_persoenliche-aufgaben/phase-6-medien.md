# Phase 6 · Medien zu einer Welt für alle Nutzer

## Kontext

[Kontrakt](README.md) (Rechte, Werkzeuge) · B/Authoring/{AssetUploads,Assets,Access,Jobs,Moderation}.php, B/Services/{ContentReader,ReleaseSource,ContentFileService,MediaTypes}.php, Migrationen 021, 022, 029, 030, 034, `tools/worker/worker.mjs`, T/ASSET_REQUIREMENTS.md, [ADR-028](../../../decisions/028-besitz-rechte-und-beitraege.md), [ADR-029](../../../decisions/029-geschuetzte-auslieferung.md).

Medien und Aufträge hängen heute an einem Entwurf (`Access::assetDraft`), den nur sein Ersteller hat. Der Worker übernimmt nur Aufträge des angemeldeten Kontos (`Jobs::claim`, `j.user_id = ?`).

## Umsetzung

- [ ] ADR-044 „Weltmedien“: Jeder, der eine Welt spielen darf, darf Medien zu ihr hinzufügen. Alle, die sie spielen dürfen, können sie abrufen. Das Kontingent zählt beim Hochladenden. Verworfen: Sichtbarkeit je Profil.
- [ ] Migration nach Kontrakt. Die Fremdschlüssel auf `drafts` bleiben, MySQL prüft sie bei `NULL` nicht. Auf `jobs` und `asset_uploads` den Fremdschlüssel `world_id` auf `worlds` ergänzen, falls er nur über den Entwurf bestand.
- [ ] `Access::assetTarget(array $args, string $family): array{world, draft, owner, job}` ersetzt `assetDraft` in den Upload-Werkzeugen. Genau eines von `draft_id`, `world_id`, `job_id`, sonst `invalid_target`. `draft_id` wie bisher. `world_id` verlangt `assets:write` und eine spielbare Welt über `visibleRelease`, der Betreiber darf jede nicht gesperrte. `job_id` verlangt einen von dieser Verbindung übernommenen Auftrag mit gültiger Frist, Welt, Entwurf und Besitzer kommen aus dem Auftrag.
- [ ] `AssetUploads`: Bei `world_id` oder Auftrag ohne Entwurf `shared = 1` und `contribution_id` null eintragen. Wiederholungsschutz dann über `job_requests`, weil `draft_requests` einen Entwurf verlangt. Kontosperre und Kontingent gelten für den Besitzer.
- [ ] `Jobs::request` mit `world_id`: Stilsatz aus der Welt des aktiven Release (`release_objects`, Art `world`). Verweise auf Medien des Release und hinzugefügte Medien zulassen. `scene_compile` bleibt beim Entwurf.
- [ ] `Jobs::claim`, `finish`, `run`: Ist das Konto Betreiber, `image` und `speech` aller Konten übernehmen, ältester zuerst. Abgelaufene Fristen dann ebenfalls kontenübergreifend freigeben. Abschluss und Fehlschlag prüfen weiter `claimed_family`. Kontingent zählt beim Auftraggeber. `scene_compile` bleibt beim eigenen Konto.
- [ ] `Assets::inventory`: `shared = 1` der Welt gehört in jede Auswahl. Wer die Welt nur spielt, sieht in `search_assets` und `get_asset` die hinzugefügten Medien und die des aktiven Release, nie Entwurfsmedien des Besitzers. Der Besitzer darf hinzugefügte Medien auch in Entwürfen und Releases verwenden.
- [ ] Auslieferung über die bestehende Adresse `/content/worlds/{welt}/{release}/{medium}`. Steht das Medium nicht im Manifest, in `ReleaseSource` nach `Access::play` ein Medium mit derselben Welt, `shared = 1` und `status = 'ready'` aus `Assets::ROOT` liefern, mit Hashprüfung. Alles andere bleibt 404. Das Frontend braucht keine Änderung.
- [ ] `remove_shared_asset`: Hochladender oder Betreiber setzt `status = 'blocked'`. Einträge der Welt in `task_set_checks` löscht Phase 7 an dieser Stelle.
- [ ] `worker.mjs`: beim Hochladen `job_id` statt `draft_id` senden. README des Workers: Mit dem Betreiberkonto arbeitet er für alle Nutzer.
- [ ] Im Zuge der Werkzeugänderung die Eingaben so beschreiben, dass ein Chat-Client ohne Dateizugriff `request_asset_generation` mit `world_id` als Hauptweg erkennt.

## Abnahmekriterien

- [ ] Konto C (nur Spieler) beauftragt zu einer für C sichtbaren Welt ein Bild und eine Aufnahme. Der Worker mit Betreiberkonto liefert beide, C findet sie mit `search_assets`, der Browser spielt sie ab.
- [ ] C kann weder zu einer unsichtbaren Welt hinzufügen noch Entwurfsmedien des Besitzers sehen oder abrufen. Ohne Anmeldung und ohne Weltzugriff bleibt jede Medienadresse gesperrt.
- [ ] Uploads und Aufträge mit `draft_id`, Beiträge und Gebäudeaufträge funktionieren wie vorher. Ein Nichtbetreiber übernimmt weiter nur eigene Aufträge.
- [ ] Ein entferntes Medium ist nicht mehr abrufbar. `composer lint` ist grün.

## Report-Back

Status `complete` für die Umsetzung. [ADR-062](../../../decisions/062-weltmedien.md) und Migration 053 dokumentieren bzw. ergänzen den Bestand. Die Änderung umfasst Zielwahl, Besitz und Kontingent, Leihen, Mediensuche, geschützte Auslieferung, Sperren, Worker und Werkzeugbeschreibungen. Der Spieler im Abnahmeszenario benötigt für MCP die Autorenrolle gemäß dem Abgleich vom 25.12. Reine Spielerkonten können berechtigte Weltmedien im Browser abrufen.

PHP-Lint und JavaScript-Syntaxprüfung für den Worker waren erfolgreich. Datenbankmigration, Auslieferung und Durchlauf mit Worker und Browser sind offen. Phase 7 ergänzt die Invalidierung von `task_set_checks` beim Sperren in `Moderation::removeSharedAsset`.
