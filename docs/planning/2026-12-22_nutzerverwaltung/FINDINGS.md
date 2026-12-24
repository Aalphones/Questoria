# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [ ] → Phase 2: `backend/src/Validators/ProfileValidator.php` enthält die vier bisherigen Dateinamen. Beim Ergänzen der acht neuen Bilder die Liste zusammen mit `AVAILABLE_AVATARS` erweitern. Ein unverändert zurückgesendeter Bildname bleibt gültig.
- [ ] → Phase 3: `GET /api/admin/users` liefert bei einem Altkonto ohne Profil vor dem ersten Profilabruf `profile_id: null` und den Anmeldenamen als Anzeigename. Für Verwaltungsaktionen die Kontonummer `id` verwenden.
- [ ] → Phase 7: Vor Auslieferung Bestandsnamen mit @ oder Leerzeichen am Rand zusammen mit Mehrfachprofilen prüfen. Die Anmeldung deutet @ als E-Mail. Die lokale Abnahme lief unter MySQL 8.4.9, die Servermigration steht aus.
