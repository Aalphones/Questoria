# Phase 7 · Aufgabensätze prüfen und aktivieren

## Kontext

[Kontrakt](README.md) · B/Authoring/{MissionFlow,PoolDraws,DataPools,DataFlow,DraftGraph,DraftValidator,DefinitionSchema,DataValues,Assets,Jobs}.php, B/Services/ReleaseSource.php, B/Mcp/LearningTools.php aus Phase 4, B/Controllers/LearningController.php aus Phase 2, Tabelle `release_objects` (Migration 023). Vault: `systeme/mysql.md` → Fehlerklassen.

`MissionFlow::check($mission, $path, $objects, $levels, $cards)` spielt eine Mission mit allen möglichen Ziehungen durch und meldet Fehler mit Pool-Eintrag. Diese Prüfung gilt unverändert auch für persönliche Aufgaben, wenn der Pool in `$objects['data_pool']` vorher ersetzt wird.

## Umsetzung

### Prüfen

- [ ] Migration für `task_sets`, `task_set_active`, `task_set_checks`. Schema v2: `check` am Pool-Eintrag nach Kontrakt, Referenz im selben Commit.
- [ ] `B/Authoring/Arithmetic.php`: Ausdruck aus ganzen Zahlen, `+`, `-`, `*`, `/` und Klammern mit eigenem Parser berechnen. `−`, `·`, `×`, `÷` und `:` vorher vereinheitlichen. Höchstens 100 Zeichen, Division nur ohne Rest, nie `eval`.
- [ ] `B/Authoring/TaskChecks.php`, je Eintrag: Bei `check` das Ergebnis mit dem Lösungsfeld vergleichen. Zahl direkt, Text und Listeneinträge müssen genau eine Zahl enthalten, bei `options_field` und `index_field` zählt die Beschriftung der bezeichneten Option. Abweichung ist `wrong_solution` mit errechnetem Wert im Hinweis. Lernziel mit `is_arithmetic` ohne `check` ist `missing_check`. Unbekanntes Lernziel ist `unknown_objective`. Zwei Einträge mit gleichem `value` sind `duplicate_entry`.
- [ ] Hinweise ohne Sperre: `unverified` nennt Einträge ohne `check`, die der Agent noch einmal lesen soll. `numbers_missing` nennt Einträge, deren sichtbarer Text eine Zahl des Ausdrucks nicht enthält.
- [ ] `TaskChecks` läuft auch in der Vollprüfung einer Welt über die Standardpools. Dort ist `wrong_solution` ein Blocker, die übrigen Befunde sind Warnungen, damit bestehende Welten gültig bleiben.
- [ ] `B/Authoring/TaskSets.php::inspect(world, release, pool, entries)`: Definitionen aus `release_objects` laden, Pool ersetzen, dann der Reihe nach `DefinitionSchema` (Version 2), `DataPools::check`, Verbot von `$content` im Satz und im Standardpool (`pool_not_adaptable`), Medien mit passender Rolle aus Release oder `shared = 1`, `TaskChecks`, `MissionFlow::check` für jede Mission, die den Pool nennt. Missionen, Lernstufen und Karten so übergeben wie `DraftGraph::check`. Die dafür nötige Vorbereitung dort als statische Methode herausziehen, eigener Commit ohne Verhaltensänderung.
- [ ] Ein Pool, den keine Mission des Release nutzt, ist `pool_unused`.

### Speichern und aktivieren

- [ ] `save_task_set`: `Access::learner` für jedes Profil. Die Welt muss für das Konto des Profils spielbar sein, nicht nur für den Aufrufer. Geprüft wird einmal gegen den aktiven Release, gespeichert in einer Transaktion je Profil eine neue Version, dann aktiviert. Scheitert die Prüfung, wird nichts gespeichert. `dry_run` prüft nur. Wiederholung mit gleichem `idempotency_key` über `job_requests`.
- [ ] Medien dürfen noch in Arbeit sein: An Stelle einer Medien-ID ist `job:<job_id>` erlaubt, wenn der Auftrag zur selben Welt gehört, vom Aufrufer stammt und die passende Rolle liefert. Dann wird alles außer diesen Medien geprüft und der Satz als `waiting` gespeichert. Der bisherige Satz bleibt aktiv.
- [ ] `TaskSets::settle`: Sind alle Aufträge `ready`, IDs einsetzen, vollständig prüfen, `ready` setzen und aktivieren, sofern keine neuere Version desselben Profils und Pools gespeichert ist. Ist ein Auftrag endgültig `failed`, Status `rejected` mit Grund. Aufrufen am Ende von `Jobs::finish` für wartende Sätze mit diesem Auftrag und beim Lesen über `get_task_sets`. Ein Fehler darin darf den Auftrag nicht scheitern lassen.
- [ ] `get_task_sets` und `activate_task_set` nach Kontrakt. Verwendung je Mission mit gezogener Anzahl, Filtern (`tags`, `ids`, `all`, `any`) und erwartetem Datentyp ausgeben, damit der Agent passende Einträge baut. Nur `ready` lässt sich aktivieren.
- [ ] Neue Releases: Fehlt für Satz und Release ein Eintrag in `task_set_checks`, beim Abruf der Liste durch den Browser einmal prüfen und merken. Nicht bestanden heißt Standardaufgaben und Zustand `incompatible` mit Grund in `get_task_sets`. Zwei gleichzeitige Prüfungen dürfen sich überschreiben.
- [ ] `remove_shared_asset` löscht die Einträge der Welt in `task_set_checks`.
- [ ] Beide Leserouten des Kontrakts in `LearningController`. Ein Satz ist nur über sein eigenes Profil und nur bei `ready` abrufbar.
- [ ] Phase 2 nachziehen: Lernziele der Ergebnisse aus dem Satz lesen.

## Abnahmekriterien

- [ ] Abgelehnt mit Pfad und Hinweis werden: 7 + 5 mit Lösung 13, zwei gleiche richtige Optionen, fehlende Aufnahme bei gebundener Aufnahme, weniger Einträge als gezogen werden, Belohnungsverweis, unbekanntes Lernziel. Nach jeder Ablehnung ist der vorherige Satz aktiv.
- [ ] Ein Satz mit zwei laufenden Medienaufträgen wartet, wird nach dem zweiten Abschluss von selbst aktiv und nach einem gescheiterten Auftrag abgelehnt.
- [ ] Der Betreiber speichert denselben Satz für zwei Profile verschiedener Konten. Konto B erhält für ein Profil von A `not_found`.
- [ ] Nach einem Folgerelease mit geändertem Aufgabenformat liefert die Liste keinen Satz, nach einem verträglichen denselben.
- [ ] Prüfdauer für 100 Einträge und drei Missionen steht im Report-Back. `composer lint` ist grün.

## Report-Back
