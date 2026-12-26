# Befunde

Format: `- [ ] → Phase N: <Erkenntnis>`. Erledigte Einträge abhaken.

- [x] → Phase 2: Beschriftungen für neue Rechte stehen an zwei Stellen: `Consent::choose` (`match` ohne Vorgabe, ein fehlendes Recht bricht die Zustimmungsseite ab) und `frontend/src/app/features/account/account.ts`.
- [x] → Phase 2: `Consent::offered` ist die Stelle, an der ein Konto ohne wirksames Recht abgewiesen wird (heute 403); dorthin gehört „Dieses Konto darf nur spielen.“
- [x] → Phase 3: Rechteprüfungen gehen über `Scopes::allowed`, die Rolle liefert `Scopes::role`. Ein weiteres Recht braucht `Scopes::ALL`, bei Betreiberrechten `OPERATOR_ONLY`, dazu eine Beschriftung in `Consent::choose` und in `frontend/src/app/models/scopes.ts`. Alle 26 Rechte zusammen haben 408 Zeichen, die Token-Spalten fassen 512.
- [x] → Phase 5: `CreateUserValidator::role()` und `disabledScopes()` sowie `UserRepository::managedUsers()` sind für `users:manage` wiederverwendbar. Der Schutz der Betreiberkonten steht heute in `UserAdminController` und muss für MCP gemeinsam genutzt werden, nicht kopiert.
- [ ] → Phase 8: Migration 044 macht alle vorhandenen Konten einmalig zu Autoren. Danach Konten, die nur spielen sollen, auf der Seite „Nutzer“ zurückstufen. Auf MariaDB ist sie ungeprüft. Bestehende Verbindungen des Betreibers haben die neuen Rechte erst nach neuem Verbinden.
- [ ] → Phase 6: Die Zustimmung erteilt immer alle Rechte des Kontos. Anleitungen dürfen nicht empfehlen, beim Verbinden weniger Rechte zu wählen; ausschalten geht erst danach unter „Verbundene Apps“ ([ADR-042](../../decisions/042-verbindungen-bleiben-bestehen.md)).
- [ ] → Phase 8: Ungeprüft gegen den Server sind gleichzeitige Erneuerung auf MariaDB, erneutes Verbinden in ChatGPT ohne Löschen des Connectors, der Worker und `tools/m2/probes/`. Beim Worker danach alle Rechte außer `content:read`, `assets:write` und `jobs:work` ausschalten.
- [x] → Phase 4: `development_proposals` gibt es schon seit Migration 045, der erste Migrationspunkt entfällt. Zustände, Übergänge und Verlauf liegen in `Board`; `Board::locked` umschließt auch eigene Schritte und lässt nur Betreiber durch, `submit_proposal` für Autoren braucht deshalb den Rahmen aus `Documents`. `JobRequests` (Wiederholschutz) und `Cursor` (Blättermarke) sind wiederverwendbar.
- [x] → Phase 4: Anzeige und Vorgängerliste lesen den Titel aus `input.title`, neue Aufträge müssen ihn dort ablegen.
- [x] → Phase 4: Wird ein Vorgänger abgebrochen, ist der abhängige Auftrag nie mehr übernehmbar, denn Vorgänger müssen `ready` sein. Beim Abbrechen warnen, mit abbrechen oder die Abhängigkeit lösen; zu entscheiden.
- [x] → Phase 4: Das Löschen eines Konzepts setzt `jobs.proposal_id` auf NULL. Offene Aufträge deshalb vorher abbrechen, sonst bleiben sie ohne Vorschlag übernehmbar. Medienaufträge zeigen `proposal_id` nicht an, `list_jobs` filtert aber danach.
- [ ] → Phase 7: Jeder Entwicklungsauftrag nennt in `actions` die gerade möglichen Entscheidungen, für Autoren leer. `Board` braucht nur die Kontonummer und ist ohne MCP nutzbar.
- [ ] → Phase 8: Migration 045 ist auf MariaDB ungeprüft. Den Bildauftrag über den unveränderten Worker erst danach laufen lassen.
- [x] → Phase 5: `delete_concept` über `Documents::deleteConcept` führen, dort sitzt die Sperre bei offenen Aufträgen (`open_jobs`). `delete_user` muss vor dem Löschen in derselben Transaktion `Proposals::cancelOwnedBy` aufrufen. `Tool::define` baut Werkzeuge samt Kennzeichen für den Wiederholschutz.
- [ ] → Phase 6: `development` in `get_concept` erscheint nur mit dem Recht `development:read`. Ersetzte Entwürfe eines Plans bleiben als abgebrochene Aufträge erhalten und stehen in `list_jobs`, nicht in `get_concept`.
- [ ] → Phase 7: `Proposals` braucht nur die Kontonummer und ist ohne MCP und ohne Wiederholschlüssel nutzbar. `job_counts` zählt abgebrochene Aufträge mit, die Auftragsliste lässt sie weg. `invalid_transition`, `already_submitted` und `open_jobs` gehören auf HTTP 409.
- [ ] → Phase 8: Die Werkzeuge für Vorschläge und Pläne sind nur auf MySQL geprüft, nicht auf MariaDB. Beim Durchlauf auch einen Vorgänger abbrechen und den angehaltenen Auftrag fortsetzen.
- [ ] → Phase 6: Der ausgelieferte Leitfadentext aus `041_guides.sql` sagt noch, der Betreiber übernehme Vorschläge „im Browser“. Die Migration läuft nicht erneut; nach der Auslieferung mit `save_guide` ändern. Passwörter und eigenes Profilbild-Hochladen bleiben Browser-Sache.
- [ ] → Phase 8: Migration 046 (`audit_log.source`) ist auf MariaDB ungeprüft.
