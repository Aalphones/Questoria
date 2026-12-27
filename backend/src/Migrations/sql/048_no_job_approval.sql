-- Abnahme und Planfreigabe entfallen (ADR-055). Die ENUM-Werte draft und review bleiben ungenutzt stehen.
UPDATE jobs SET status = 'ready' WHERE status = 'review' AND type IN ('plan','implement','content','asset');
UPDATE jobs SET status = 'pending' WHERE status = 'draft' AND type IN ('plan','implement','content','asset');

-- Neue Fassung nur, solange der Leitfaden unverändert ist. Eigene Änderungen des Betreibers bleiben stehen.
INSERT IGNORE INTO document_versions (document_id, version, title, body, note, author_name, source, created_at)
SELECT document_id, 2, 'Entwicklung: vom Vorschlag zum fertigen Auftrag', 'Ideen für Questoria laufen als Vorschlag: Spielkonzept, Annahme, Plan, Aufträge, fertig. Vom Telefon wird vorgeschlagen und entschieden, am Rechner wird gebaut.

## Vorschlagen: `submit_proposal`

1. Konzept mit `save_concept` anlegen. Die Gliederung steht im Leitfaden `konzeptvorlage`, lesbar mit `get_guide`.
2. Auf Wunsch des Nutzers mit `submit_proposal` einreichen. Darüber entscheidet der Betreiber.
3. Den Stand zeigt `list_proposals`. Aufträge und Begründung liefert `get_concept` unter `development`.
4. Einen abgelehnten Vorschlag mit `save_concept` überarbeiten und mit `submit_proposal` erneut einreichen.

## Entscheiden vom Telefon: `review_proposal`, `review_job`

Vor jeder Entscheidung dem Nutzer den Inhalt zeigen und die Antwort abwarten.

1. Neue Vorschläge: `list_proposals` mit status `submitted`, den Text liest `get_concept`.
2. Entscheiden mit `review_proposal`: `accept` legt einen Planauftrag an, `reject` braucht eine Begründung in `note`.
3. Den Stand der Aufträge zeigt `list_jobs` mit area `development`. Mit `review_job` lässt sich anhalten, fortsetzen oder abbrechen.
4. Ein einzelner Auftrag ohne Plan entsteht mit `submit_job`.

## Bauen am Rechner mit dem Repository: `claim_job`, `heartbeat_job`, `complete_job`

1. `claim_job` mit den Arten `plan`, `implement`, `content` oder `asset`. Es kommt nur, was keine offenen Vorgänger hat.
2. Die Übernahme gilt 2 Stunden. Bei längerer Arbeit mit `heartbeat_job` verlängern.
3. Planauftrag: das Konzept mit `get_concept` lesen, im Repository planen, die Aufträge mit `submit_plan` einreichen. Sie sind sofort offen. `plan_ref` nennt Pfad und Commit.
4. Fertig: `complete_job` mit `result.summary`. Der Auftrag steht damit auf fertig. Geht es nicht: `fail_job` mit dem Grund.
5. Ein neuer Plan ersetzt alle noch nie übernommenen Aufträge früherer Pläne. Die ersetzten stehen als abgebrochen in `list_jobs`, nicht in `get_concept`.', '', 'Questoria', 'browser', UTC_TIMESTAMP()
FROM documents WHERE document_id = '6c656974666164656e00000000000006' AND version = 1;

UPDATE documents SET version = 2, title = 'Entwicklung: vom Vorschlag zum fertigen Auftrag', summary = 'Vorschlagen, entscheiden und am Rechner bauen. Die Anleitung von get_agent_guide zum Thema entwicklung.', updated_at = UTC_TIMESTAMP(6)
WHERE document_id = '6c656974666164656e00000000000006' AND version = 1;
