# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [x] → Phase 2: `backend/src/Validators/ProfileValidator.php` enthält die vier bisherigen Dateinamen. Beim Ergänzen der acht neuen Bilder die Liste zusammen mit `AVAILABLE_AVATARS` erweitern. Ein unverändert zurückgesendeter Bildname bleibt gültig.
- [x] → Phase 3: `GET /api/admin/users` liefert bei einem Altkonto ohne Profil vor dem ersten Profilabruf `profile_id: null` und den Anmeldenamen als Anzeigename. Für Verwaltungsaktionen die Kontonummer `id` verwenden.
- [ ] → Phase 7: Vor Auslieferung Bestandsnamen mit @ oder Leerzeichen am Rand zusammen mit Mehrfachprofilen prüfen. Die Anmeldung deutet @ als E-Mail. Die lokale Abnahme lief unter MySQL 8.4.9, die Servermigration steht aus.
- [x] → Phase 3: Das angemeldete Konto liefert `is_admin`. Der Dialog `ui/avatar-picker/` bietet mit `allowUpload=false` die festen Bilder für die Nutzerverwaltung an. Der Eintrag „Nutzer“ gehört in das vorhandene Profilmenü der Kopfleiste.
- [ ] → Phase 7: Die acht neuen `avatar_*.png` liegen in der Drive-Ablage hinter `data/avatars/`. Für die feste Auswahl müssen die Dateien separat auf den Server übertragen und nach der Anmeldung unter `/content/avatars/` geprüft werden.
- [ ] → Phase 5: `B/Documents/Documents.php` bringt `locked` (Kontosperre zuerst, dann Lesen), `once` (Wiederholungsschutz), `nextVersion` und `writeVersion` für Leitfäden mit. Konzepte ändert nur ihr Eigentümer, deshalb genügt dort die Kontosperre. Einen Leitfaden ändern mehrere Betreiber, dafür zusätzlich die Dokumentzeile sperren. `SELECT … FOR UPDATE OF` kennt MariaDB auf dem Server nicht.
- [ ] → Phase 5: `document_versions.author_name` ist Pflicht. `writeVersion` trägt bisher immer das eigene Konto als Autor ein. Bei einer Freigabe müssen dort der Vorschlagende und in `approved_by_name` der Freigebende stehen.
- [ ] → Phase 6: Antwortformate und Statuscodes der Konzept-Routen stehen im Kontrakt der README. Die Liste nennt `owner_name` auch bei eigenen Konzepten, den Titel der verknüpften Welt nicht. Er kommt aus dem Weltkatalog. Dateien liegen unter `/api/concepts/{id}/files/{fileId}` und lassen sich dort direkt in `<img>` und `<audio>` einsetzen.
- [ ] → Phase 7: Backend und Frontend zusammen ausliefern. Die Adressen für Konzeptdateien (`/upload/concept/…`, `/concept-files/…`) erreichen PHP erst über die geänderte Regel in `frontend/public/.htaccess`. Auf dem Server prüfen: PUT über 256 KiB, Leseadresse, Migration 040 unter MariaDB mit allen fünf Tabellen.
- [ ] → Phase 7: `concept:read` und `concept:write` erscheinen in verbundenen Apps erst nach einer neuen Verbindung, in ChatGPT erst nach Löschen und Neuanlage des Connectors.
