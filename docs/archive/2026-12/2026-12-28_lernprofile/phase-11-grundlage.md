# Phase 11 · Stufen und Lernstand speichern

## Kontext

[Kontrakt](README.md) · B/Controllers/LearningController.php, B/Repositories/LearningRepository.php, B/Validators/LearningResultsValidator.php, B/Mcp/LearningTools.php (alle aus M3d), B/Migrations/sql/, T/schemas/v2/content.schema.json, T/JSON_SCHEMA_REFERENCE.md, `docs/conventions/php.md`. Vault: `systeme/mysql.md` → Fehlerklassen.

## Umsetzung

- [x] ADR-064 „Anpassung rechnet der Browser“: Kontrakt und Regeln der README, verworfen: Anpassung nur durch den Agenten, Bestätigung durch den Betreiber.
- [x] Migration (nächste freie Nummer): `learning_results.stage` TINYINT Vorgabe 2, Tabelle `learning_rules` nach Kontrakt.
- [x] Schema v2 und Referenz: `stage`, `help_text`, `help_audio_path` am Pool-Eintrag; `help_audio_path` mit Medienrolle `voice` in der Vollprüfung.
- [x] Ergebnisroute nimmt `stage` 1–3 an (Vorgabe 2).
- [x] Leseroute `learning-state` nach Kontrakt, Profilprüfung wie in `LearningController::store`.
- [x] MCP `get_learner_profile` und `set_learning_rule`; Leitfaden `lernaufgaben` um Stufen und Regeln ergänzen.

## Abnahmekriterien

- [x] Nach Umplanung vom 30.12. nur Migration auf der Wegwerf-Datenbank und PHP-Lint prüfen.

## Report-Back

30.12.2026, complete. MySQL 8.4 hat Migration 060 angewandt. Stufe 2 ist Vorgabe, der Leitfaden steht auf Version 2. PHP-Lint erfolgreich. Keine HTTP- oder MCP-Probe.
