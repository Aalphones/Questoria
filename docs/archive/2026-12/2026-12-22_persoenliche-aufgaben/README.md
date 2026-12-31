# Persönliche Aufgaben per MCP

**Archiviert am 31.12.2026.**

Stand 22.12.2026, freigegeben. Start nach der [Nutzerverwaltung](../2026-12-22_nutzerverwaltung/README.md) (M3a), dem [Spielausbau](../2026-12-24_spielausbau/README.md) (M3b) und dem [Nachtatelier](../2026-12-22_nachtatelier-kapitel-1/README.md) (M3c), vor M4. Seitdem hat jeder Nutzer genau ein Profil, „Profil“ meint hier dessen interne Zeile. Voraussetzung ist Schemaversion 2 mit Datenpools auf questoria.info (M3 Phase 17). Von der 3D-Arbeit in M4 hängt nichts ab. **Vorgemerkte Erweiterung (24.12.2026):** Die Schwesterwelten [Lexoria](../../../planning/2026-12-24_lexoria/README.md) und [Numeria](../../../planning/2026-12-24_numeria/README.md) sollen direkt nach der laufenden Umsetzung soweit möglich parallel entstehen — vor Planungsstart die dortigen gemeinsamen Lücken (Options-Audio, 48-px-Lautsprecher vs. 44 px, Modus-Trennung gehört/gelesen, Tonausfall-Filter) abgleichen statt doppelt bauen.

Ziel: Eine Welt bringt Standardaufgaben mit. Claude oder ChatGPT liest per MCP die Ergebnisse eines Spielerprofils und hinterlegt dafür eigene Aufgaben samt Bildern und Aufnahmen. Jeder Nutzer kann das für seine Profile, der Betreiber für alle.

**Angepasst am 25.12.2026** an die [Entwicklungssteuerung](../2026-12-25_entwicklungssteuerung/README.md), die vorher gebaut wird: Phase 1 ist dorthin vorgezogen und entfällt hier. Statt „jeder Nutzer“ gelten die Rollen: Autor und Betreiber arbeiten per MCP, Spieler haben keine Verbindung; wer das Profil eines Spielers bearbeiten darf, ist der Betreiber. Die neuen Rechte `learning:read` und `learning:write` gehören in die Obergrenze von Autor und Betreiber und laufen über `Scopes::allowed`. In Phase 6 sind `jobs.draft_id` und `draft_revision` bereits nullbar. Migrationsnummern ab der dann nächsten freien. Die Phasen 2 bis 10 vor Start gegen diesen Stand lesen.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Verbindungen bleiben ohne Zusatzwahl bestehen](phase-1-verbindung.md) | standard | vorgezogen in die [Entwicklungssteuerung](../2026-12-25_entwicklungssteuerung/phase-1-verbindung.md) |
| 2 | [Lernziele und Ergebnisse speichern](phase-2-protokoll.md) | standard | complete |
| 3 | [Ergebnisse im Spiel erfassen](phase-3-erfassung.md) | heikel | complete |
| 4 | [Ergebnisse per MCP lesen](phase-4-auswertung.md) | standard | complete |
| 5 | [Aufnahmen und alle Aufgabentypen dynamisch](phase-5-aufgabentypen.md) | standard | complete |
| 6 | [Medien zu einer Welt für alle Nutzer](phase-6-medien.md) | heikel | complete |
| 6a | [Betreiber bearbeitet fremde Welten](phase-6a-fremde-welten.md) | heikel | complete |
| 7 | [Aufgabensätze prüfen und aktivieren](phase-7-aufgabensaetze.md) | heikel | complete |
| 8 | [Mit persönlichen Aufgaben spielen](phase-8-spielen.md) | heikel | complete |
| 9 | [Beispiel, Toolkit und lokale Abnahme](phase-9-abnahme.md) | standard | gestrichen |
| 10 | [Auslieferung und Lauf aus Claude und ChatGPT](phase-10-betrieb.md) | standard | gestrichen, Auslieferung in Phase 14 |

Die Phasen laufen nacheinander. Jede liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md), [AGENTS.md](../../../../AGENTS.md) und die dort genannten Konventionen. B steht für `backend/src/`, A für `frontend/src/app/`, T für `data/_authoring/`.

## Umplanung 30.12.2026

Von Sascha entschieden, geht allen älteren Abschnitten vor. Phase 9 (Beispiele, Probewelten, lokaler Gesamtlauf) und Phase 10 als eigene Abnahme entfallen. Die Auslieferung übernimmt [Phase 14](../2026-12-28_lernprofile/phase-14-auslieferung.md). Der Lauf aus Claude und ChatGPT und der Gerätetest bleiben offene Abnahme. Der offene Befund zu fehlenden Städten in den M3-Beispielen wird nicht bearbeitet.

## Abgleich 30.12.2026

Grundlage ist der ausgelieferte Master `942ff53`. Dieser Abschnitt hat bei Abweichungen Vorrang. Phasen 2 bis 6a bleiben abgeschlossen. Die Auslieferung belegt weder die einzelnen Migrationen noch einen vollständigen Lauf mit Worker und externen Clients.

- Phase 7 prüft persönliche Sätze gegen das veröffentlichte Schema und die aktuellen Bindungen der Mission. Bei Mehrfachauswahl mit `correct_indices` darf die Prüfung keine einzelne Lösung unterstellen. Unpassende Prüffelder mit Pfad zurückweisen. Ein Release ohne nutzbare Missionspools erhält keine künstliche Mission.
- Phase 8 berücksichtigt Abenteuer und Heldenmissionen mit Pools. Direkte Einzelspiele bleiben beim eigenen Partiestart. Beim Fortsetzen müssen Aufgabensatz, Ziehung und Zwischenstand zusammen erhalten bleiben, auch bei einer begonnenen Mehrfachauswahl. Alte Spielstände ohne Satz bleiben lesbar.
- Phase 9 ergänzt die M3-Beispiele und die Lernwelt um den Pflichtbeitrag zur gemeinsamen Stadt. Die Vollprüfung des Entwurfs allein reicht nicht aus. Phase 10 prüft die Veröffentlichung und den Medienlauf mit der vorhandenen Worker-Diagnose.

## Abgleich 28.12.2026

Gegen den heutigen Stand gelesen. Wo eine Phasendatei oder der Kontrakt abweicht, gilt dieser Abschnitt.

- ADR-Nummern sind 067 für das Lernprotokoll, 062 für Weltmedien und 063 für Betreiber im Besitzkontext. Die Migrationen 051 bis 054 enthalten Lernprotokoll, Leitfaden, Weltmedien und Worker-Diagnose. Weitere Migrationen erhalten beim Start die nächste freie Nummer.
- Der Leitfaden `lernaufgaben` liegt seit Migration 052 im Leitfaden-Speicher. Änderungen über eine Folgemigration ausliefern.
- `platformer` (nur mit Wertungstoren, je Tor ein Ergebnis), `memory` und `light_sequence` sind bewertete Typen und gehören ins Protokoll (Phase 3) und zu den gebundenen Aufnahmen (Phase 5).
- Ergebnisse tragen zusätzlich `mode` und `audio_failed` (Spalten in `learning_results`, Felder der Route, Phasen 2 und 3). `mode`: `read` im Lesemodus ohne Antippen eines Lautsprechers, `assisted` im Lesemodus nach Antippen, sonst `heard`. `audio_failed`: eine Aufnahme der Aufgabe ließ sich nicht abspielen. Grundlage für [Lernprofile](../2026-12-28_lernprofile/README.md) und [Schwesterwelten](../2026-12-28_schwesterwelten/README.md).
- Phase 10: Deploy und private Beispielwelt sind mit dem Auftrag vom 28.12.2026 freigegeben, ohne vorherige Sicherung.

## Kontrakt

### Wie persönliche Aufgaben ins Spiel kommen

Eine Mission bleibt unverändert und zieht ihre Aufgaben wie bisher mit `generate` aus einem `data_pool`. Der Pool im Release enthält die Standardaufgaben. Ein **Aufgabensatz** ersetzt für ein Profil den Inhalt genau eines Pools (`entries`). Ablauf, Aufgabentyp, Anzahl und Belohnung legt weiter die Mission fest. Ohne passenden Satz spielt die Standardfassung.

Pools, in denen ein `$content`-Verweis vorkommt (Karten, Belohnungspakete), sind nicht anpassbar, und ein Satz darf keinen enthalten. Sonst ließen sich über Aufgaben Belohnungen ändern.

### Rechte

| Wer | Darf |
|---|---|
| Jeder Nutzer | Ergebnisse, Aufgabensätze aller Profile des eigenen Kontos lesen und ändern, Medien zu jeder Welt hinzufügen, die er spielen darf, Lernziele anlegen |
| Betreiber (`OPERATOR_USER_IDS`, vorhandene Prüfung `Scopes::isOperator`) | dasselbe für alle Konten, Profile und Welten, dazu fremde Lernziele ändern, hinzugefügte Medien entfernen und Geschichte, Missionen und Karten fremder Welten bearbeiten und veröffentlichen (Phase 6a) |

Zwei neue OAuth-Rechte: `learning:read` und `learning:write`, beide vorausgewählt. Medien laufen über das vorhandene `assets:write`. Für den Betreiber gibt es kein eigenes OAuth-Recht, das Konto entscheidet. Fremde Profile antworten für Nichtbetreiber wie nicht vorhandene (`not_found`). MCP-Antworten enthalten Profilnummer und Kontonummer, nie Anzeigename, Benutzername oder E-Mail.

### Datenbank

Für Aufgabensätze die nächste freie Migrationsnummer verwenden. IDs wie im Bestand `ascii_bin`, JSON als `LONGTEXT` mit `JSON_VALID`, kein Typ `JSON` (MySQL sortiert sonst Schlüssel um).

- `learning_objectives`: `objective_id` PK, `subject`, `grade` null, `title`, `is_arithmetic`, `created_by` null, `updated_at`.
- `learning_runs`: PK `(profile_id, run_id)`, `world_id`, `release_id`, `episode_id`, `status` open|completed, `started_at`, `updated_at`. FK Profil mit `ON DELETE CASCADE`.
- `learning_results`: PK `(profile_id, run_id, step, round, item)` (`step` ist der Platz des Events in der Mission, `item` die Frage innerhalb eines Schritts, etwa das Klettertor, sonst 0), `mode`, `audio_failed`, `event_type`, `set_id` null, `entries` JSON-Liste aus `{pool_id, entry_id}`, `objectives` JSON-Liste, `question`, `given` null, `expected` null, `correct`, `retries`, `duration_ms`, `occurred_at`. FK auf `learning_runs` mit Cascade.
- `task_sets`: `set_id` PK, `profile_id` (Cascade), `world_id`, `pool_id`, `version`, `entries`, `note`, `status` waiting|ready|rejected, `problem` null, `created_by`, `created_at`, UNIQUE `(profile_id, world_id, pool_id, version)`. Inhalt ist nach `ready` unveränderlich.
- `task_set_active`: PK `(profile_id, world_id, pool_id)`, `set_id` null, `updated_by`, `updated_at`.
- `task_set_checks`: PK `(set_id, release_id)`, `passed`, `problem` null, `checked_at`.
- `world_assets.shared` TINYINT, Vorgabe 0. `asset_uploads.draft_id`, `jobs.draft_id`, `jobs.draft_revision` werden nullbar, `asset_uploads.job_id` kommt dazu.

### Routen für den Browser

Sitzung und eigenes Profil wie in `StatisticsController::requireOwnProfile`. Es sind Speicher- und Leserouten, keine Spielregeln.

- `POST /api/profiles/{profileId}/learning-results` mit `{run_id, world_id, release_id, episode_id, status, results: [...]}`, höchstens 50 Ergebnisse. Ein Ergebnis ist `{step, round, item?, event_type, set_id?, entries?, question?, given?, expected?, correct, retries, duration_ms, mode, audio_failed?, occurred_at}`, `occurred_at` als ISO-8601 mit Zeitzone (`toISOString()`). Antwort `{"ok": true}`. Wiederholung ist wirkungslos.
- `GET /api/profiles/{profileId}/task-sets?world_id=…&release_id=…` → `{"sets": [{"pool_id", "set_id"}]}`, nur aktive und zu diesem Release passende.
- `GET /api/profiles/{profileId}/task-sets/{setId}?world_id=…&release_id=…` → `{"id": <pool_id>, "entries": [...]}` wie eine Pool-Antwort.

### MCP-Werkzeuge

| Werkzeug | Eingabe | Ergebnis |
|---|---|---|
| `get_guide` | `lernaufgaben` | Vorhandenen Leitfaden lesen |
| `list_learners` | `cursor?` | Profilnummer, Kontonummer, `own`, gespielte Welten, letzte Aktivität |
| `get_learning_results` | `profile_id`, `view` summary\|items, `world_id?`, `objective_id?`, `days?` (Vorgabe 30, höchstens 365), `cursor?` | Zusammenfassung je Lernziel oder einzelne Antworten, dazu begonnene und beendete Läufe |
| `get_task_sets` | `profile_id`, `world_id`, `pool_id?` | ohne Pool die anpassbaren Pools samt Zustand, mit Pool Standardaufgaben, aktiver Satz, Versionen, Verwendung in Missionen |
| `save_task_set` | `profile_ids` (1–50), `world_id`, `pool_id`, `entries`, `note`, `dry_run?`, `idempotency_key` | Prüfergebnis, je Profil `set_id`, Version, Status, `warnings` |
| `activate_task_set` | `profile_id`, `world_id`, `pool_id`, `set_id` oder `null` | frühere Version wieder aktiv, bei `null` Standardaufgaben |
| `list_learning_objectives` | `subject?`, `grade?`, `query?`, `cursor?` | Katalog |
| `save_learning_objective` | `objective_id`, `subject`, `grade?`, `title`, `is_arithmetic` | angelegt oder geändert |
| `remove_shared_asset` | `asset_id`, `reason` | Medium gesperrt, betroffene Sätze fallen auf Standard zurück |

Bestehende Werkzeuge: `prepare_asset_upload`, `finalize_asset_upload`, `import_asset` und `request_asset_generation` nehmen statt `draft_id` auch `world_id`. Die Upload-Werkzeuge nehmen zusätzlich `job_id`. Genau eine der Angaben ist Pflicht. `search_assets` zeigt Mitspielenden die hinzugefügten Medien und die des aktiven Release.

### Zusätzliche Felder eines Pool-Eintrags (Schema v2, optional)

- `learning_objective`: ID aus dem Katalog.
- `check`: `{"expression": "7 + 5", "answer_field": "value.loesung"}` oder statt `answer_field` das Paar `options_field` und `index_field`. Der Server rechnet nach.

## Finale Abnahmekriterien

- [ ] Ein Profil spielt eine Mission mit Standardaufgaben. Ein Agent liest per MCP Lernziel, Frage, gegebene Antwort, Versuche und Dauer dieser Aufgaben und findet keinen Namen in den Antworten.
- [ ] Derselbe Agent hinterlegt für dieses Profil neue Aufgaben mit eigenem Bild und eigener Aufnahme. Ab der nächsten Mission erscheinen sie dort. Ein zweites Profil sieht weiter die Standardaufgaben.
- [ ] Der Betreiber kann dasselbe für ein Profil eines fremden Kontos. Ein anderer Nutzer kann es nicht und erfährt nicht, dass es das Profil gibt.
- [ ] Der Betreiber ändert Geschichte und Karte einer Welt eines anderen Kontos und veröffentlicht sie. Andere Nutzer können das nicht.
- [ ] Eine falsche Rechnung, ein fehlendes Medium, eine unspielbare Aufgabe und ein Belohnungsverweis werden mit Pfad und Abhilfe abgelehnt. Der bisherige Satz bleibt aktiv.
- [ ] Wechselt der Satz mitten in einer Mission, läuft sie mit ihren bisherigen Aufgaben zu Ende, auch nach Neuladen.
- [ ] Der Ablauf „Ergebnisse lesen, Aufgaben samt Medien einstellen“ gelingt aus Claude und aus ChatGPT mit OAuth, auch am nächsten Tag ohne neue Anmeldung.
- [ ] Welten ohne Lernaufgaben, bestehende Spielstände und Missionen ohne Pools verhalten sich wie vorher.

## Unsicherste Stellen

- 🟡 **ChatGPT am Handy.** Laut OpenAI-Hilfe (gelesen 22.12.2026) lassen sich eigene MCP-Server nur im Web verbinden. Ob ein dort verbundener Server in der Handy-App nutzbar ist, steht nicht dort. Vorab prüfbar mit `get_identity` in der App, vollständig in Phase 10.
- 🟡 **ChatGPT unbeaufsichtigt.** Ob ein geplanter ChatGPT-Lauf Schreibwerkzeuge ohne Bestätigung ausführt, ist nicht belegt. Phase 10 prüft das mit einem echten geplanten Lauf. Fällt es durch, übernimmt Claude den Zeitplan, ChatGPT arbeitet im Chat.
- 🟡 **Prüfdauer auf Strato.** Die Vollprüfung spielt alle betroffenen Missionen durch. Phase 7 misst sie lokal, Phase 10 auf dem Server mit einem Pool aus 100 Aufgaben. Über 5 Sekunden wird die Stichprobe in `MissionFlow` für Aufgabensätze verkleinert.
- 🟡 **Medien brauchen deinen Rechner.** Bilder und Aufnahmen entstehen über den Desktop-Worker. Ist er aus, bleibt der neue Satz wartend und der alte aktiv.

## Von mir gesetzt

- In fremden Welten handelt der Betreiber als deren Besitzer. Der Besitzer sieht die Änderungen als eigenen Entwurf, das Protokoll nennt den Betreiber.
- Aufgabensätze werden nach bestandener Prüfung sofort aktiv, ohne Freigabe von Hand. Der Weg zurück ist `activate_task_set`.
- Hinzugefügte Medien sind für alle sichtbar, die die Welt spielen dürfen. Eine Trennung je Profil gibt es nicht, weil sie nur Rechteaufwand brächte.
- Dynamische Aufnahmen gelten für die Aufgabenfrage. Dialogzeilen behalten feste Aufnahmen.
- Den Schwierigkeitsgrad steuert der Agent über die Aufgaben. Die gewählte Lernstufe im Spielstand ändert er nicht, sonst widersprächen sich Server und Browser.
- Ergebnisse bleiben, bis das Profil gelöscht wird.

## Erwogene Alternative

Persönliche Kopien ganzer Missionen oder Releases je Nutzer. Damit ließe sich auch der Ablauf anpassen, aber jede Weltänderung müsste in alle Kopien nachgezogen werden, und Spielstände hingen an abweichenden Releases. Der Ersatz einzelner Pools nutzt Ziehung, Prüfung und Fortsetzen aus M3 unverändert.

## Summary

Persönliche Aufgabensätze, Lernprotokoll und Medienzugriff sind ausgeliefert.

## Files touched

Lernprotokoll, MCP-Autorentools, Medien, Spielstand und Aufgabenbindung.

## Commits

8f4fdf2, f0866a1, 5df5539, f4dac53, 92ad855, fd893fe, 3934878a, 1676dab7.

## Deviations from plan

Phasen 9 und 10 entfielen als eigene Stationen. Phase 14 übernahm die Auslieferung.

## Follow-ups

Der durchgehende Profil- und Medienlauf mit OAuth aus Claude und ChatGPT sowie mit einem bestehenden Spielstand auf questoria.info ist offen.
