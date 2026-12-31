# Phase 2 · Lernziele und Ergebnisse speichern

## Kontext

[Kontrakt](README.md) (Datenbank, Routen) · B/Controllers/StatisticsController.php, B/Repositories/StatisticsRepository.php, B/Validators/StatisticsValidator.php als Muster für Schichtung und Profilprüfung, `backend/public/index.php` (Routen), B/Migrations/, [Lernzielkatalog](../../../knowledge/lerninhalte-hessen-klasse-1.md) Abschnitte 4.2, 5.2, 6.2, 14.1, `docs/conventions/php.md`. Vault: `systeme/mysql.md` → Fehlerklassen (Typ `JSON` sortiert Schlüssel um), `topics/strato-shared-hosting.md` (keine Transaktion um DDL).

`statistics` speichert nur vier Summen je Profil und Welt. Die Tabelle bleibt für die Ergebnisansicht bestehen und wird nicht umgebaut.

## Umsetzung

- [x] ADR-043 „Lernprotokoll und persönliche Aufgabensätze“ anlegen: Kontrakt dieser README in Kurzform, Abgrenzung zu ADR-028 (der Betreiber sieht das Lernprotokoll aller Profile, Spielstände weiter niemand außer dem Spieler) und zu Critical Rule 8 (Speicher- und Leseroute, das Backend wertet kein Spiel aus). Critical Rule 1 und 8 in `AGENTS.md` um je einen Halbsatz mit Verweis ergänzen.
- [x] Migration `learning_objectives`, `learning_runs`, `learning_results` nach Kontrakt, `CREATE TABLE IF NOT EXISTS`, Index `(profile_id, occurred_at)` auf `learning_results`.
- [x] In derselben Migration alle Lernziele des Katalogs per `INSERT IGNORE` anlegen: `grade` 1, `subject` `deutsch`, `mathematik` oder `sachunterricht` nach dem ID-Teil `deu`, `mat`, `su`. `is_arithmetic` ist 1 für genau diese IDs mit Präfix `he_gs1_mat_`: `zahlen_zerlegen`, `nachbarzahlen`, `addition_bis_10`, `subtraktion_bis_10`, `addition_subtraktion_bis_20`, `bildliche_rechnung`, `fehlende_zahl`, `sachaufgabe`, `verdoppeln`, `halbieren`. Die Anzahl gegen die Tabellenzeilen des Katalogs abgleichen und im Report-Back nennen.
- [x] `B/Validators/LearningResultsValidator.php`: Felder und Grenzen prüfen. `run_id` 1–64 Zeichen, höchstens 50 Ergebnisse, `question` bis 500, `given` und `expected` bis 200 Zeichen (mit `mb_substr` kürzen statt ablehnen), `step` und `round` ab 0, `retries` 0–1000, `duration_ms` 0–600000, `entries` höchstens 50, `event_type` aus `RoundRules::SCORED`. `occurred_at` in der Zukunft auf jetzt setzen.
- [x] `B/Repositories/LearningRepository.php`: Lauf anlegen oder aktualisieren (`completed` fällt nie auf `open` zurück), Ergebnisse mit `INSERT IGNORE`. Welt und Release müssen in `world_releases` zusammengehören, sonst 422.
- [x] Lernziele setzt der Server, nicht der Browser. Bei `entries` das `learning_objective` aus dem Satz (`task_sets`, ab Phase 7) oder aus der `data_pool`-Definition in `release_objects` lesen, bei `event_ref` aus `learning_objectives` des ausgelagerten Events. Fehlt es, bleibt die Liste leer. Bis Phase 7 wird `set_id` nur gespeichert.
- [x] `B/Controllers/LearningController.php` mit `store`, Route in `index.php`. Profilprüfung und 404 wie `StatisticsController::requireOwnProfile`.
- [x] Schema v2: `learning_objective` am Pool-Eintrag ergänzen (`$ref` id, optional), Beispiel und `JSON_SCHEMA_REFERENCE.md` im selben Commit. `check` folgt in Phase 7. `docs/code-map.md` um die Zeile „Lernprotokoll“ ergänzen.

## Abnahmekriterien

- [x] Gegen die Wegwerf-Datenbank (`tools/testdb/testdb.ps1`): Dieselbe Meldung zweimal ergibt eine Zeile je Schritt und Runde. Ein fremdes Profil antwortet 404. Löschen des Profils entfernt Läufe und Ergebnisse.
- [x] Ein Ergebnis aus einem Pool-Eintrag mit Lernziel trägt dieses Lernziel, auch wenn der Browser keines sendet.
- [x] Die Migration läuft zweimal ohne Fehler. `composer lint` ist grün.

## Report-Back

Fertig am 29.12.2026, nicht ausgeliefert.

- ADR-067 statt 043, Migration `051_learning_log.sql`. 75 Lernziele (Deutsch 17, Mathematik 30, Sachunterricht 28), davon 10 Rechenziele.
- Abweichung: `learning_results` hat zusätzlich `item` im Schlüssel. Ohne die Spalte fiele beim Klettern jedes Tor nach dem ersten weg.
- Abweichung: `he_gs1_su_müll` heißt `he_gs1_su_muell`, die ID passte weder in die ASCII-Spalte noch ins Schema.
- Der Browser sendet kein `event_ref`: Der Server findet die ausgelagerte Aufgabe über Mission und `step`.
- Geprüft gegen die Wegwerf-Datenbank (Wiederholung, Lernziele, 422, Löschkaskade, 404 für fremdes Profil), `composer lint` ohne Befund. Kein HTTP-Aufruf mit angemeldeter Sitzung.
