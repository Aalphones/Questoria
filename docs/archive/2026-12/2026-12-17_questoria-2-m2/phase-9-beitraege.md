# Phase 9 – Beiträge anlegen und einreichen

## Kontext

[Kontrakt](README.md) · ADR-028 (Beiträge, Rollen je Welt, Asset-Rechte) · Masterplan § 1.4, § 3.4 (Rechte-Tabelle, „Asset-Rechte“), § 5.8 (Beitragsablauf) · `backend/src/Authoring/Access.php`, `Drafts.php`, `DraftBatch.php`, `DraftReader.php`, `DraftValidator.php`, `Assets.php`, `backend/src/Mcp/AuthorTools.php`, Migrationen `018_drafts.sql`, `020_draft_objects.sql`, `021_world_assets.sql`, `022_draft_requests.sql`, Phase 4 (Upload), Phase 8 (Richtlinie, `get_draft_diff` mit `story_impact`).

Chesterton: In M1 verweisen `drafts(world_id, created_by)` und `world_assets(world_id, owner_id)` per Fremdschlüssel auf `worlds(world_id, owner_id)`. Damit kann die Datenbank selbst nur Entwürfe und Assets des Owners speichern – eine zweite Sicherung neben `Access`, gebaut, weil es noch keine Mitwirkenden gab. Beiträge brauchen Entwürfe und Assets anderer Accounts an derselben Welt. Die Sicherung wandert deshalb vollständig in `Access`, und jede Zeile trägt künftig, ob sie zu einem Beitrag gehört.

## Akzeptanzkriterien

- A schaltet Beiträge für seine Community-Welt an (Kinds `area`, `mission`, `event`, `reward`, `asset`). B ruft `begin_contribution` auf dem aktiven Release auf, bekommt einen eigenen Entwurf mit dem Stand des Releases, baut eine Mission samt Belohnung und eigenem Asset und reicht ein. `get_contribution` zeigt A den Diff mit Story-Auswirkungen und die Assets des Beitrags.
- B kann weder den Entwurf von A noch dessen private Assets, Richtlinie, Freigaben oder Spielstände lesen oder ändern. Ein nicht erlaubtes Kind im Beitrag wird abgelehnt. Bei ausgeschalteter Richtlinie oder ohne Spielrecht auf den Release scheitert `begin_contribution` mit `not_found`.
- C (ohne Beitrag) sieht nichts von Bs Beitrag. A sieht Bs Assets nur über den eingereichten Beitrag, nicht in `search_assets`.
- Eine Änderung nach dem Einreichen setzt den Beitrag zurück auf `draft`. `withdraw_contribution` zieht ihn zurück, der Live-Stand bleibt unverändert.

## Umsetzung

- [x] Migration `034_contributions.sql` (DDL einzeln, keine Transaktion): `contributions (contribution_id CHAR(32) PK, world_id, contributor_id INT UNSIGNED, base_release_id, draft_id, status ENUM('draft','submitted','changes_requested','rejected','withdrawn','approved','merged'), submitted_revision INT UNSIGNED NULL, diff_hash CHAR(64) NULL, validation_hash CHAR(64) NULL, summary TEXT NULL, story_impact LONGTEXT NULL, asset_rights LONGTEXT NULL, created_at, updated_at, INDEX(world_id, status), INDEX(contributor_id, status))`. `drafts`: Fremdschlüssel auf `worlds(world_id, owner_id)` entfernen, Spalte `contribution_id CHAR(32) NULL` ergänzen, neuer Fremdschlüssel `drafts(world_id) → worlds(world_id)`. `world_assets`: Fremdschlüssel auf `worlds(world_id, owner_id)` entfernen, `contribution_id CHAR(32) NULL`, Fremdschlüssel `world_assets(world_id) → worlds(world_id)` und `owner_id → users(id)`. Die Namen der alten Fremdschlüssel vorher mit `SHOW CREATE TABLE` lokal ermitteln und in der Migration ausschreiben.
- [x] `Access`: `draft()` unterscheidet Owner-Entwurf (`contribution_id IS NULL`, `created_by = owner = Account`) und Beitragsentwurf (`created_by = Account`, Beitrag im Status `draft` oder `changes_requested` zum Schreiben). Neue Prüfungen `contribution(string $id, bool $write)` (Mitwirkender), `reviewContribution(string $id)` (Owner der Welt, Beitrag nicht `draft`/`withdrawn`), `contributionBase(string $world, string $release)` (Richtlinie an, Spielrecht auf den Release, Account ist nicht Owner). Fremd = unbekannt = `not_found`. `sourceAsset` für Beitragsentwürfe: eigene Assets mit derselben `contribution_id` plus veröffentlichte Assets des Basisreleases dieser Welt.
- [x] `Drafts`/`DraftBatch`: Im Beitragsentwurf nur Kinds aus `allowed_kinds` der Richtlinie zum Zeitpunkt von `begin_contribution` (in `contributions` mitspeichern). Neue Objekt-IDs reservieren wie bisher in `world_objects`; eine Kollision mit einer bestehenden ID ist ein Fehler, keine Übernahme.
- [x] Werkzeuge: `begin_contribution(world_id, base_release, purpose)` (Scope `contribution:create`): Beitrag und Entwurf anlegen, Entwurf mit den Objekten des Basisreleases füllen (wie `begin_draft` mit `base_release`). Danach arbeiten alle M1-Werkzeuge (`upsert_*`, `apply_changes`, `validate_draft`, `get_draft_diff`) und die Upload-Werkzeuge mit dem Beitragsentwurf. `submit_contribution(contribution_id, revision, validation_hash, summary, story_impact, asset_rights)` (Scope `contribution:submit`): Vollprüfung ohne Blocker, `diff_hash` = SHA-256 des Diffs gegen die Basis, `asset_rights` = `{license, grants_world_use: true}` Pflicht für jedes neue Asset, Status `submitted`. `list_contributions(world_id?, status?, cursor?)` (Scope `content:read`: Owner sieht Beiträge seiner Welten, Mitwirkende ihre eigenen). `get_contribution(contribution_id)` (Scope `content:read`): Basis, Revision, Diff mit `story_impact`, Prüfbericht, Assets mit Lizenz, Konflikte gegen den aktuell aktiven Release. `withdraw_contribution(contribution_id, expected_revision)` (Scope `contribution:submit`, nur Mitwirkender, nicht nach `merged`).
- [x] Jede Änderung am Beitragsentwurf nach `submitted` setzt den Status auf `draft` und verwirft `diff_hash`.
- [x] `get_world` und `get_content` mit Release-Kontext: Mitwirkende mit Spielrecht und eingeschalteter Richtlinie lesen die erlaubten Definitionen des veröffentlichten Releases und den Kanon aus Phase 8. Keine Entwürfe, keine privaten Assets.
- [x] `Scopes::REMOTE` um `contribution:create`, `contribution:submit` erweitern.
- [x] Deploy backend. Proben aus den Akzeptanzkriterien mit A, B, C, auch mit geratenen IDs und mit `owner_id`/Pfad im Aufruf. (gesammelt in Phase 14, siehe README → Betrieb) — 20.12.2026, `tools/m2/probes/acceptance.mjs` Punkte 47–48.
- [x] Doku: `data/_authoring/README.md` (Beitragen), `docs/glossary.md` (Beitrag, Mitwirkender). Phasenstand in README und `STATE.md`.

## Report-Back

**Stand:** lokal umgesetzt, Lint grün, nicht deployt. Migration 034 vor dem Deploy sichern (`deploy.cmd backup`).

**Was gebaut ist**

- Migration 034: Tabelle `contributions` (zusätzlich zum Plan `allowed_kinds` und `validation_report`), `drafts` und `world_assets` mit `contribution_id`. Die alten Fremdschlüssel `drafts_ibfk_1` und `world_assets_ibfk_1` (Owner-Bindung) entfallen, ersetzt durch Bindung an Welt und Nutzer. Die Namen stimmen lokal und im Server-Abzug vom 17.12.2026 überein.
- `Access`: `draft()` nimmt Owner-Entwürfe (`contribution_id IS NULL`) oder eigene Beitragsentwürfe (`contributionDraft`). Ein Beitragsentwurf ist nur lesbar und schreibbar, solange die Richtlinie an ist und der Mitwirkende den aktiven Release spielen darf. Schreiben verlangt zusätzlich `draft`, `submitted` oder `changes_requested`, sonst `contribution_closed`. Neu: `contribution`, `reviewContribution`, `contributionBase`, `contributionSource`, `draftAssets`, `readerFor`. Das ungenutzte `sourceAsset` ist ersetzt durch `draftAssets`: Ein Beitragsentwurf sieht eigene Medien dieses Beitrags plus die Medien aus `asset_hashes` des Basisrelease, nie das Archiv des Owners.
- `Drafts::beginContribution` legt Beitrag und Entwurf mit dem Stand des aktiven Release an (gemeinsamer Teil mit `begin` in `open`). `apply` und `deprecate` lehnen Arten außerhalb der gespeicherten `allowed_kinds` ab (`kind_not_allowed`). Eine neue ID, die in `world_objects` schon vergeben ist, ergibt im Beitrag `id_taken`. Jede Änderung über `revise` setzt `submitted` zurück auf `draft` und verwirft Revision, Diff- und Prüfhash der Einreichung. `changes_requested` bleibt stehen.
- `Contributions`: `submit` (Vollprüfung mit passendem Hash, Diff nicht leer, nur erlaubte Arten, `asset_rights` genau für die neuen Medien, die der Entwurf verwendet; Diff-Hash über Basis, neue und geänderte Definitionen und entfernte Schlüssel; gleiche Revision und gleicher Hash ergeben dieselbe Antwort), `list`, `get` (Basis, aktiver Release, Revision, Einreichung mit Prüfbericht, Diff mit `story_impact`, geänderte Definitionen, Medien mit Lizenz, Konflikte), `withdraw` (schließt Beitrag und Entwurf).
- Upload und Aufträge in einen Beitragsentwurf: `assetDraft` lässt eigene Beitragsentwürfe zu. Neue Medien tragen `contribution_id`. Der Owner sieht sie in `search_assets` nie, nur über `get_contribution`.
- Lesen als Mitwirkender: `get_content`/`list_content` mit `{release_id}` brauchen kein `world_id` mehr. `get_world` liefert `story` auch an Mitwirkende (Beitragsentwurf) und an jeden mit Spielrecht bei eingeschalteter Richtlinie (Release-Kontext). `policy_revision` bleibt Owner-only.
- `Scopes::REMOTE` um `contribution:create` und `contribution:submit` erweitert. Die Zustimmungsseite hat Texte für beide; ohne sie wäre die Seite beim nächsten Verbinden mit einem Fehler abgebrochen.

**Belege (lokal)**

- `php -l` aller berührten Dateien, `php-cs-fixer` ohne Befund.
- Prüfskript gegen eine Wegwerf-MySQL 8.4 auf Port 3399 (nicht gegen `backend/.env`), 70 Prüfungen grün: alle 34 Migrationen; Richtlinie aus, ohne Spielrecht, Owner selbst, geratene und mit Leerzeichen versehene Release-ID, fehlender Scope → abgelehnt; B liest und ändert weder Owner-Entwurf noch private Medien noch Medien über Release-Kontext; nicht erlaubte Art beim Anlegen und Ablösen; Mission mit Belohnung und eigenem Medium vollständig gültig; Einreichen ohne Freigabe, mit falscher Freigabe, fremdem Medium, falschem Hash, fremdem Account; per MCP mit `owner_id` im Aufruf abgelehnt; A sieht Beitrag mit Prüfbericht, Diff, Story-Auswirkungen, Medium mit Lizenz, nicht in `search_assets`; C sieht nichts; Konflikt nach neuem aktivem Release; Änderung nach Einreichen setzt auf `draft` und blendet den Beitrag für A aus; Zurückziehen mit Revisionsprüfung, danach kein Schreiben und kein Upload; Live-Stand unverändert; ID-Kollision; Upload per `prepare`/`finalize` trägt `contribution_id`; Owner-Wege unverändert.

**Bewusste Entscheidungen**

- `begin_contribution` nur auf dem aktiven Release, ein älterer ergibt `base_conflict`. Eine Welt des eigenen Accounts ergibt `not_found` wie eine fremde unbekannte.
- Lesen der Beitragsbasis (Release-Definitionen und Kanon) darf jeder mit Spielrecht bei eingeschalteter Richtlinie, auch ohne eigenen Beitrag. Der Beitragsentwurf enthält ohnehin den ganzen Release-Stand.
- Medien sind keine Art im Schemakatalog. Uploads in einen Beitrag hängen deshalb nicht an `allowed_kinds`, nur an der eingeschalteten Richtlinie.
- Schaltet der Owner die Richtlinie aus oder entzieht das Spielrecht, kann der Mitwirkende seinen Entwurf weder lesen noch ändern. `list_contributions` und `withdraw_contribution` gehen weiter.
- `story_impact` in `submit_contribution` ist der Text des Mitwirkenden. Die berechneten Auswirkungen stehen in `get_contribution` unter `diff.story_impact`.

**Offen für Phase 14 (Proben auf questoria.info)**

- Alle Akzeptanzkriterien mit A, B, C auf dem Server, auch mit geratenen IDs und `owner_id`/Pfad im Aufruf. B und C brauchen eine neue Verbindung, damit die zwei neuen Rechte im Token stehen.

**20.12.2026 · Serverprobe.** `tools/m2/probes/acceptance.mjs`: B reicht einen Beitrag mit Mission, Belohnung und eigenem Asset ein (47), geratene Beitrags-ID und `owner_id` im Aufruf werden abgewiesen (48). Migration 034 lief beim Deploy ohne Fehler.
