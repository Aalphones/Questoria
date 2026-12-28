# Phase 11 · Stufen und Lernstand speichern

## Kontext

[Kontrakt](README.md) · B/Controllers/LearningController.php, B/Repositories/LearningRepository.php, B/Validators/LearningResultsValidator.php, B/Mcp/LearningTools.php (alle aus M3d), B/Migrations/sql/, T/schemas/v2/content.schema.json, T/JSON_SCHEMA_REFERENCE.md, `docs/conventions/php.md`. Vault: `systeme/mysql.md` → Fehlerklassen.

## Umsetzung

- [ ] ADR-064 „Anpassung rechnet der Browser“: Kontrakt und Regeln der README, verworfen: Anpassung nur durch den Agenten, Bestätigung durch den Betreiber.
- [ ] Migration (nächste freie Nummer): `learning_results.stage` TINYINT Vorgabe 2, Tabelle `learning_rules` nach Kontrakt.
- [ ] Schema v2 und Referenz: `stage`, `help_text`, `help_audio_path` am Pool-Eintrag; `help_audio_path` mit Medienrolle `voice` in der Vollprüfung.
- [ ] Ergebnisroute nimmt `stage` 1–3 an (Vorgabe 2).
- [ ] Leseroute `learning-state` nach Kontrakt, Profilprüfung wie in `LearningController::store`.
- [ ] MCP `get_learner_profile` und `set_learning_rule`; Leitfaden `lernaufgaben` um Stufen und Regeln ergänzen.

## Abnahmekriterien

- [ ] Gegen die Wegwerf-Datenbank: fremdes Profil antwortet 404, je Lernziel höchstens 8 Ergebnisse, keine mit `audio_failed`. `composer lint` grün.

## Report-Back
