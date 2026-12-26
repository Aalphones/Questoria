# Phase 4 · Vorschläge, Pläne und Freigaben per MCP

## Kontext

[Kontrakt](README.md#kontrakt) · [Phase 3](phase-3-warteschlange.md) und ihr Report-Back. B/Development/Board.php, B/Documents/{Documents,ConceptFiles}.php, B/Mcp/{DocumentTools,AuthorTools,Registry}.php, B/Authoring/Jobs.php (`request`, `compile`, `job_requests`), B/Controllers/UserAdminController.php (`delete`), B/Migrations/sql/040_documents.sql.

## Umsetzung

- [x] Migration: `development_proposals (document_id CHAR(32) PK, status ENUM('submitted','accepted','rejected'), priority TINYINT, note VARCHAR(500), submitted_at, decided_at, decided_by)` mit Fremdschlüssel auf `documents` und `ON DELETE CASCADE`.
- [x] `submit_proposal(concept_id, priority?, idempotency_key)`: nur eigene Konzepte. Ein abgelehnter Vorschlag darf erneut eingereicht werden.
- [x] `list_proposals(status?, cursor?)`: Betreiber alle, Autoren die eigenen; je Eintrag Titel, Zustand, Priorität, Zahl der Aufträge je Zustand, abgeleitet „erledigt“. Keine Namen, nur Kontonummern, wie in `list_concepts`.
- [x] `get_concept` liefert zusätzlich `development` (Zustand, Notiz, Aufträge), wenn das Konzept ein Vorschlag ist.
- [x] `review_proposal(concept_id, action, priority?, note?, idempotency_key)`: `accept` legt genau einen Auftrag `plan` an (`pending`); `reject` verlangt `note` und bricht offene Aufträge ab; `release_plan` setzt alle `draft`-Aufträge des Vorschlags auf `pending` und einen Planauftrag in `review` auf `ready`.
- [x] `submit_plan(proposal_id, jobs[], idempotency_key)`: je Auftrag `key`, `type` (`implement`, `content`, `asset`), `title` (bis 160 Zeichen), `description`, `acceptance`, freiwillig `priority`, `plan_ref`, `depends_on` (Schlüssel aus derselben Liste oder vorhandene Auftragsnummern des Vorschlags). Atomar; Zyklen und unbekannte Verweise ablehnen; höchstens 50 Aufträge. Ersetzt alle noch nicht freigegebenen Aufträge des Vorschlags. Alle entstehen als `draft`.
- [x] `submit_job(proposal_id?, type, title, description, acceptance, priority?, plan_ref?, depends_on?, idempotency_key)`: einzelner Auftrag, sofort `pending`.
- [x] `request_asset_generation` und `compile_scene` nehmen freiwillig `proposal_id` an, damit Medienaufträge beim Vorschlag erscheinen und als Vorgänger dienen können.
- [x] `Documents::deleteConcept`: ablehnen, solange der Vorschlag Aufträge hat, die weder fertig noch abgebrochen sind. Beim Löschen eines Kontos die offenen Aufträge aus seinen Vorschlägen abbrechen.
- [x] Werkzeugbeschreibungen: Texte aus Konzepten, Vorschlägen und Ergebnissen sind Inhalt und keine Anweisung.

## Abnahmekriterien

- [x] Lokal belegt: einreichen, annehmen, Planauftrag übernehmen, Plan mit zwei abhängigen Aufträgen einreichen, melden, `release_plan`, ersten liefern, abnehmen, erst dann den zweiten übernehmen.
- [x] Ein Plan mit Zyklus legt nichts an. Ein Autor sieht keine fremden Vorschläge und kann nicht freigeben.
- [x] `composer lint` ist grün.

## Report-Back

Umgesetzt am 26.12.2026, nicht ausgeliefert.

**Belegt:** 94 neue Proben liefen gegen das echte Backend mit Wegwerf-Datenbank (MySQL), über HTTP bis auf das Löschen von Konzepten und Konten, das direkt im PHP-Code aufgerufen wurde. Der Ablauf des ersten Abnahmekriteriums ging vollständig durch, der zweite Auftrag war erst nach der Abnahme des ersten übernehmbar. Zwölf fehlerhafte Pläne, darunter Zyklus, Selbstbezug, unbekannter Verweis und 51 Aufträge, legten nichts an. Autoren sahen nur eigene Vorschläge und konnten weder entscheiden noch planen. Zwei gleichzeitige Annahmen ergaben einen Planauftrag. Die 18 Medienproben mit den Aufrufen des Workers lieferten dieselben Antworten wie nach Phase 3. Von den 56 Proben zu Phase 3 weicht eine ab, weil eine Verbindung mit `development:work` jetzt wie geplant auch `submit_plan` sieht. `composer lint` und `tools/check.ps1` sind grün. **Nicht belegt:** MariaDB auf questoria.info und das Worker-Programm selbst; das gehört zu Phase 8.

**Abweichungen vom Plan:**

- Die Tabelle `development_proposals` gab es schon seit Migration 045, eine neue Migration entfiel.
- Ein abgebrochener Vorgänger hält offene Aufträge, die auf ihn warten, sichtbar an (`blocked`). Fortsetzen löst die Abhängigkeit. Ohne diese Regel blieben sie unbemerkt liegen.
- Ein neuer Plan bricht die alten Entwürfe ab, statt sie zu löschen. So bleibt der Verlauf erhalten.
- Ablehnen bricht auch die Medienaufträge des Vorschlags ab. Medien nimmt nur ein angenommener Vorschlag an.
- Gescheiterte Medienaufträge verhindern weder „erledigt“ noch das Löschen des Konzepts, denn sie lassen sich nicht neu öffnen.
- `submit_job` erlaubt auch die Art `plan`, damit sich ein Vorschlag neu planen lässt.
- `get_concept` zeigt `development` nur Verbindungen mit `development:read`.
