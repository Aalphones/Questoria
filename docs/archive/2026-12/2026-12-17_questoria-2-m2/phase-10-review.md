# Phase 10 – Beiträge prüfen, übernehmen und veröffentlichen

## Kontext

[Kontrakt](README.md) · ADR-028 („Nur der Owner genehmigt die Übernahme, und zwar eine exakte Revision“), ADR-030 (Manifest mit Beiträgen und Credits) · Masterplan § 5.8 (Zustände, Merge, Rebase, Konflikte) und M2-Abschnitt „Zusätzliche Community-Abnahme“ · Phase 9 (Beiträge, `Access::reviewContribution`), Phase 2 (`Releases::package`, `publish_release`), Phase 7 (Vorschau) · `backend/src/Authoring/Drafts.php`, `DraftBatch.php`, `DraftReader.php`, `DraftValidator.php`.

## Akzeptanzkriterien

- A lehnt einen Beitrag ab, der Live-Stand bleibt unverändert. Beim zweiten fordert A Änderungen an, B ändert und reicht neu ein, A stimmt genau der neuen Revision zu und übernimmt sie in einen eigenen Entwurf. Erst `publish_release` macht die Mission spielbar. Bis dahin spielt C den alten Release.
- Ändert A nach der Zustimmung parallel dasselbe Objekt im Zielentwurf, meldet `merge_contribution` einen Konflikt mit Objektliste und ändert nichts. Eine Zustimmung zu einer älteren Revision oder einem anderen `diff_hash` ist ungültig.
- `rebase_contribution` auf einen neueren Release meldet Konflikte oder liefert eine neue Revision; eine vorherige Zustimmung verfällt.
- B kann den eigenen Beitrag weder genehmigen noch übernehmen noch veröffentlichen. Ein Token von A ohne `contribution:review` bzw. `contribution:merge` scheitert. Eine nicht zugelassene Lizenz blockiert die Übernahme mit `RIGHTS_REVIEW_REQUIRED`.
- Das Manifest des neuen Releases nennt den Beitrag und B als Mitwirkenden. C spielt nach dem Publish die neue Mission, ohne Fortschritt zu verlieren.
- A öffnet eine Vorschau des eingereichten Beitrags (Phase 7) und spielt ihn.

## Umsetzung

- [x] Migration `035_contribution_decisions.sql`: `contribution_decisions (id BIGINT AUTO_INCREMENT PK, contribution_id, owner_id, revision INT UNSIGNED, diff_hash CHAR(64), decision ENUM('approve','request_changes','reject'), reason TEXT, target_draft_id NULL, target_revision NULL, created_at)`.
- [x] `review_contribution(contribution_id, expected_revision, diff_hash, decision, reason)` (Scope `contribution:review`, nur Owner über `Access::reviewContribution`, Beitrag `submitted`, Revision und `diff_hash` stimmen): Entscheidung speichern, Status `approved`, `changes_requested` oder `rejected`, `audit_log`.
- [x] `merge_contribution(contribution_id, approved_revision, expected_target_revision, target_draft_id?, idempotency_key)` (Scope `contribution:merge`, nur Owner): Beitrag `approved` mit passender Zustimmung (gleiche Revision, gleicher `diff_hash`, Beitragsentwurf seitdem unverändert). Zielentwurf = offener Owner-Entwurf `target_draft_id` oder neuer Owner-Entwurf auf dem aktiven Release. Dreiseitiger Abgleich je Objekt (Kind + ID) zwischen Basis B, Beitrag C und Ziel T: C = B → nichts; T = B → C übernehmen; T = C → nichts; sonst Konflikt. Neue IDs aus C, die in T schon existieren und anders sind → Konflikt. Bei mindestens einem Konflikt keine Änderung, Antwort `MERGE_CONFLICT` mit Liste. Sonst eine Revision im Zielentwurf (über `DraftBatch`), danach Vollprüfung; Blocker → Rückgängig in derselben Transaktion. Status `merged`, Zielrevision in der Entscheidung, `audit_log`.
- [x] Lizenzprüfung vor dem Merge: jedes neue Asset des Beitrags trägt eine Lizenz aus der Liste `own`, `CC0-1.0`, `CC-BY-4.0` und `grants_world_use: true`; sonst `RIGHTS_REVIEW_REQUIRED`. Übernommene Assets bleiben im Besitz des Mitwirkenden (`owner_id`), sind aber über die Release-Manifeste der Welt auslieferbar.
- [x] `rebase_contribution(contribution_id, expected_revision, new_base_release)` (Scope `contribution:create`, nur Mitwirkender): Abgleich wie beim Merge gegen den neuen Release; bei Konflikten keine Änderung und Liste; sonst Beitragsentwurf auf neuer Basis mit neuer Revision, Status `draft`.
- [x] `Releases::package`: Manifest um `contributions: [{contribution_id, contributor: <username>, summary}]` für alle seit dem Basisrelease übernommenen Beiträge und `asset_credits: [{asset_id, origin, license, owner: <username>}]` erweitern.
- [x] Vorschau-Route aus Phase 7 lässt den Owner eingereichte Beiträge seiner Welt sehen (`preview_draft` mit `contribution_id` statt `draft_id`, Scope `contribution:review`).
- [x] `Scopes::REMOTE` um `contribution:review`, `contribution:merge` erweitern (nicht vorausgewählt auf der Zustimmungsseite).
- [x] Deploy backend. Proben aus den Akzeptanzkriterien und aus der „Zusätzlichen Community-Abnahme“ des Masterplans mit A, B, C; Spiel nach dem Publish im Browser mit C. — 20.12.2026 per Skript. Spiel von C im Browser offen: Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [x] Doku: `data/_authoring/README.md` (Prüfen und Übernehmen), `docs/glossary.md`. Phasenstand in README und `STATE.md`.

## Report-Back

**Stand:** lokal umgesetzt, Lint grün, nicht deployt. Migration 035 vor dem Deploy sichern (`deploy.cmd backup`). Deploy und Proben laufen gesammelt in Phase 14.

**Was gebaut ist**

- Migration 035: Tabelle `contribution_decisions` wie geplant. Zusätzlich `world_assets.world_use` (übernommenes Beitragsmedium darf in Owner-Entwürfen der Welt verwendet werden) und ein neuer Fremdschlüssel für `preview_links`: Der alte `preview_links_ibfk_1` band den Link an (Entwurf, Ersteller); der Beitragslink des Owners zeigt aber auf den Entwurf des Mitwirkenden. Jetzt gebunden an (Welt, Entwurf) und an den Nutzer, die Besitzprüfung macht `Access`.
- `ContributionReview::review`: nur Owner, nur Status `submitted`, Revision und `diff_hash` müssen stimmen (`revision_conflict`, `diff_mismatch`), Begründung Pflicht. `reject` schließt Beitrag und Entwurf. Dieselbe Entscheidung wiederholt liefert dieselbe Antwort.
- `ContributionReview::merge`: gültig ist nur die letzte Entscheidung, wenn sie `approve` für genau diese Revision mit dem aktuellen `diff_hash` ist und der Beitragsentwurf seitdem unverändert ist (`approval_invalid`). Lizenzprüfung über die Freigaben der Einreichung (`RIGHTS_REVIEW_REQUIRED`). Zielentwurf ist ein offener Owner-Entwurf oder ein neuer auf dem aktiven Release (dann `expected_target_revision` 0). Dreiseitiger Abgleich in `MergePlan`, bei Konflikt `MERGE_CONFLICT` mit `conflicts: [{kind, id, reason}]` in der Fehlerantwort. Danach Vollprüfung des Zielentwurfs, Blocker → `validation_failed` mit `blockers`. Alles in einer Transaktion samt Wiederholungsschutz über `OwnerRequests`; Beitragsentwurf wird geschlossen.
- `Contributions::rebase`: nur der Mitwirkende, nur auf den aktiven Release, Abgleich wie beim Merge; ohne Konflikt ersetzt der Stand des neuen Release den Entwurf plus eigene Änderungen, Status `draft`, neue Revision.
- `Releases`: Paketbau in `store` ausgelagert. Manifest mit `contributions` (übernommen in diesen Entwurf) und `asset_credits` (alle Medien; Lizenz aus der Freigabe bei Beitragsmedien). `packageContribution` verpackt einen eingereichten Beitrag mit der Lesesicht des Mitwirkenden (`Access::reviewerView`) für die Vorschau.
- `preview_draft` nimmt `contribution_id` statt `draft_id`, verlangt dann zusätzlich `contribution:review`. `get_contribution` liefert neu `decisions` (Entscheidung, Revision, Begründung), damit der Mitwirkende angeforderte Änderungen liest.
- Fehlerantworten tragen jetzt den Hinweis aus `DraftError` und dessen Zusatzfelder (vorher wurde der Hinweis verworfen, auch bei `missing_asset_rights` aus Phase 9).
- `Scopes::REMOTE` und Zustimmungsseite kennen `contribution:review` und `contribution:merge`, beide nicht vorausgewählt.

**Belege (lokal)**

- `php -l` aller berührten Dateien, `php-cs-fixer` ohne Befund.
- Wegwerf-MySQL 8.4 auf Port 3399 (nicht `backend/.env`), alle 35 Migrationen. Prüfskript 68/68 grün: Ablehnen (Live-Stand bleibt, Beitrag nicht mehr bearbeitbar, nicht übernehmbar, Begründung für B lesbar); B genehmigt und übernimmt eigenen Beitrag nicht, veröffentlicht nicht; A ohne `contribution:review` bzw. `contribution:merge` scheitert, auch per MCP; falscher `diff_hash`, ältere Revision; Änderungen anfordern, B ändert und reicht neu ein, A stimmt genau der neuen Revision zu; B ändert danach nicht mehr; Vorschau des Beitrags für A mit Beitragsmedium, nicht für B oder C, nicht ohne Recht; nicht zugelassene Lizenz blockiert; parallele Owner-Änderung am selben Gebiet ergibt Konflikt mit Objektliste und ändert nichts; Übernahme in neuen Entwurf, Wiederholung idempotent; leeres Belohnungsobjekt bleibt Objekt; Medium bleibt bei B, ist im Owner-Archiv; ohne Publish bleibt der alte Release aktiv; nach Submit und Publish nennt das Manifest Beitrag und B, `asset_credits` mit Besitzer und Lizenz, Mission und Medium sind live; Rebase ohne Konflikt (Owner-Stand plus eigene Änderung, Zustimmung verfallen, Diff nur die eigene Änderung), Rebase mit Konflikt ändert nichts; Rechte angeboten, nicht vorausgewählt.
- Prüfskript aus Phase 9 auf derselben Datenbank weiter grün.

**Abweichungen vom Plan**

- Die Übernahme schreibt nicht über `DraftBatch`, sondern über `Drafts::merge` (im gemeinsamen Rahmen `revise`). `DraftBatch` prüft Operationen aus Werkzeugaufrufen und würde Ablösungsmarker und leere Objekte verändern; die Übernahme schreibt das gespeicherte JSON des Beitrags unverändert.
- Lizenzprüfung über die Lizenz der Nutzungsfreigabe (`asset_rights`), nicht über `world_assets.license`. Die Freigabe ist die Erklärung für genau diese Welt.
- Rebase-Konflikte melden denselben Code `MERGE_CONFLICT`.

**Offen für Phase 14**

- Alle Kriterien mit A, B, C auf questoria.info, auch C spielt nach dem Publish ohne Fortschrittsverlust (lokal nicht prüfbar) und die Vorschau des Beitrags im Browser. A braucht eine neue Verbindung mit `contribution:review` und `contribution:merge` angehakt.
- 🟡 Migration 035 löscht `preview_links_ibfk_1` per Namen. Lokal stimmt der Name; auf dem Server entsteht die Tabelle erst mit Migration 032 im selben Deploy und bekommt nach der Namensregel denselben Namen.
- Schaltet der Owner die Beitragsrichtlinie aus oder entzieht dem Mitwirkenden das Spielrecht, scheitert die Vorschau des Beitrags (`not_found`), weil die Lesesicht des Mitwirkenden dann nichts mehr sieht. Prüfen und Übernehmen gehen weiter.

**20.12.2026 · Serverprobe.** `tools/m2/probes/acceptance.mjs` Punkte 49–58: B genehmigt nicht selbst, A fordert Änderungen an und stimmt genau der neuen Revision zu, A lehnt einen Beitrag ab, Lizenzfehler sperrt die Übernahme (`RIGHTS_REVIEW_REQUIRED`), Konflikt nach paralleler Owner-Änderung (`MERGE_CONFLICT`), Übernahme ohne Publish lässt C auf dem alten Release, Publish mit Credits nennt B im Manifest, C spielt die neue Mission ohne Fortschrittsverlust (über die Spielstand-API), Rebase eines alten Beitrags meldet den Konflikt. `audit_log`: `contribution.approve`, `.reject`, `.request_changes`, `.merge` vorhanden.
