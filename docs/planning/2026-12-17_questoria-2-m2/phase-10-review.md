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

- [ ] Migration `035_contribution_decisions.sql`: `contribution_decisions (id BIGINT AUTO_INCREMENT PK, contribution_id, owner_id, revision INT UNSIGNED, diff_hash CHAR(64), decision ENUM('approve','request_changes','reject'), reason TEXT, target_draft_id NULL, target_revision NULL, created_at)`.
- [ ] `review_contribution(contribution_id, expected_revision, diff_hash, decision, reason)` (Scope `contribution:review`, nur Owner über `Access::reviewContribution`, Beitrag `submitted`, Revision und `diff_hash` stimmen): Entscheidung speichern, Status `approved`, `changes_requested` oder `rejected`, `audit_log`.
- [ ] `merge_contribution(contribution_id, approved_revision, expected_target_revision, target_draft_id?, idempotency_key)` (Scope `contribution:merge`, nur Owner): Beitrag `approved` mit passender Zustimmung (gleiche Revision, gleicher `diff_hash`, Beitragsentwurf seitdem unverändert). Zielentwurf = offener Owner-Entwurf `target_draft_id` oder neuer Owner-Entwurf auf dem aktiven Release. Dreiseitiger Abgleich je Objekt (Kind + ID) zwischen Basis B, Beitrag C und Ziel T: C = B → nichts; T = B → C übernehmen; T = C → nichts; sonst Konflikt. Neue IDs aus C, die in T schon existieren und anders sind → Konflikt. Bei mindestens einem Konflikt keine Änderung, Antwort `MERGE_CONFLICT` mit Liste. Sonst eine Revision im Zielentwurf (über `DraftBatch`), danach Vollprüfung; Blocker → Rückgängig in derselben Transaktion. Status `merged`, Zielrevision in der Entscheidung, `audit_log`.
- [ ] Lizenzprüfung vor dem Merge: jedes neue Asset des Beitrags trägt eine Lizenz aus der Liste `own`, `CC0-1.0`, `CC-BY-4.0` und `grants_world_use: true`; sonst `RIGHTS_REVIEW_REQUIRED`. Übernommene Assets bleiben im Besitz des Mitwirkenden (`owner_id`), sind aber über die Release-Manifeste der Welt auslieferbar.
- [ ] `rebase_contribution(contribution_id, expected_revision, new_base_release)` (Scope `contribution:create`, nur Mitwirkender): Abgleich wie beim Merge gegen den neuen Release; bei Konflikten keine Änderung und Liste; sonst Beitragsentwurf auf neuer Basis mit neuer Revision, Status `draft`.
- [ ] `Releases::package`: Manifest um `contributions: [{contribution_id, contributor: <username>, summary}]` für alle seit dem Basisrelease übernommenen Beiträge und `asset_credits: [{asset_id, origin, license, owner: <username>}]` erweitern.
- [ ] Vorschau-Route aus Phase 7 lässt den Owner eingereichte Beiträge seiner Welt sehen (`preview_draft` mit `contribution_id` statt `draft_id`, Scope `contribution:review`).
- [ ] `Scopes::REMOTE` um `contribution:review`, `contribution:merge` erweitern (nicht vorausgewählt auf der Zustimmungsseite).
- [ ] Deploy backend. Proben aus den Akzeptanzkriterien und aus der „Zusätzlichen Community-Abnahme“ des Masterplans mit A, B, C; Spiel nach dem Publish im Browser mit C.
- [ ] Doku: `data/_authoring/README.md` (Prüfen und Übernehmen), `docs/glossary.md`. Phasenstand in README und `STATE.md`.

## Report-Back
