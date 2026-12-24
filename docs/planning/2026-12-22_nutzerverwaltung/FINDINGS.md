# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [x] → Phase 2: `backend/src/Validators/ProfileValidator.php` enthält die vier bisherigen Dateinamen. Beim Ergänzen der acht neuen Bilder die Liste zusammen mit `AVAILABLE_AVATARS` erweitern. Ein unverändert zurückgesendeter Bildname bleibt gültig.
- [x] → Phase 3: `GET /api/admin/users` liefert bei einem Altkonto ohne Profil vor dem ersten Profilabruf `profile_id: null` und den Anmeldenamen als Anzeigename. Für Verwaltungsaktionen die Kontonummer `id` verwenden.
- [ ] → Phase 7: Vor Auslieferung Bestandsnamen mit @ oder Leerzeichen am Rand zusammen mit Mehrfachprofilen prüfen. Die Anmeldung deutet @ als E-Mail. Die lokale Abnahme lief unter MySQL 8.4.9, die Servermigration steht aus.
- [x] → Phase 3: Das angemeldete Konto liefert `is_admin`. Der Dialog `ui/avatar-picker/` bietet mit `allowUpload=false` die festen Bilder für die Nutzerverwaltung an. Der Eintrag „Nutzer“ gehört in das vorhandene Profilmenü der Kopfleiste.
- [ ] → Phase 7: Die acht neuen `avatar_*.png` liegen in der Drive-Ablage hinter `data/avatars/`. Für die feste Auswahl müssen die Dateien separat auf den Server übertragen und nach der Anmeldung unter `/content/avatars/` geprüft werden.
