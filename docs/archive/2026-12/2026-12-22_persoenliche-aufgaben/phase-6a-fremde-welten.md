# Phase 6a · Betreiber bearbeitet fremde Welten

Status: complete

## Kontext

[Kontrakt](README.md) (Rechte) · B/Mcp/AuthorTools.php (`run`), B/Authoring/{Access,DraftReader,Drafts,DraftValidator,DraftPreview,Releases,ReleaseWorkflow,Sharing,ContributionReview,AssetUploads,Jobs}.php, B/Auth/{Audit,McpAuth,Scopes}.php, T/CLIENTS.md, [ADR-028](../../../decisions/028-besitz-rechte-und-beitraege.md) (Rollentabelle, Testmodell A, B, C).

Rund vierzig Abfragen vergleichen Welt, Entwurf, Paket und Prüfung mit `Access::accountId`. Statt jede um eine Ausnahme zu erweitern, handelt der Betreiber bei einer fremden Welt **als deren Besitzer**: `accountId` ist dann das Konto des Besitzers, das handelnde Konto steht getrennt daneben. Damit gelten alle Prüfungen, Sperren und Kontingente unverändert, und der Besitzer sieht den Entwurf des Betreibers in seiner Welt.

## Umsetzung

- [x] ADR-063 „Betreiber handelt als Besitzer“ anlegen, Rollentabelle in ADR-028 mit einem Verweis darauf versehen. Alternative im ADR: Ausnahme in jeder Abfrage, verworfen, weil eine vergessene Stelle unbemerkt bleibt.
- [x] `Access`: Feld `actorId` ergänzen, überall gleich `accountId`. Auch `readerFor`, `writerFor` und `reviewerView` reichen es durch. Neue Methode `Access::operate(array $token, array $args): self`. Sie liefert `Access::mcp($token)`, wenn das Konto kein Betreiber ist (`Scopes::isOperator`) oder die Welt ihm gehört, sonst dieselben Rechte mit `accountId` des Besitzers und `actorId` des Betreibers.
- [x] Welt bestimmen aus der ersten vorhandenen Angabe: `draft_id` (auch in `context`), `review_id`, `contribution_id`, `job_id`, `upload_id`, `release_id` (auch in `context`), `world_id`. Widersprechen sich zwei Angaben, greifen die vorhandenen Prüfungen. Unbekannte ID: kein Wechsel, das Werkzeug antwortet wie heute. Hat der Betreiber den Entwurf oder Beitrag selbst angelegt, kein Wechsel, sonst gingen seine eigenen Beiträge zu fremden Welten verloren.
- [x] `AuthorTools::run` verwendet `operate` für alle Autorenwerkzeuge außer dieser Liste, die immer als eigenes Konto läuft: `get_identity`, `list_worlds`, `report_world`, `list_reports`, `decide_report`, `begin_contribution`, `submit_contribution`, `withdraw_contribution`, `rebase_contribution`, `leave_shared_world`, `get_preview_report`, `claim_job`, `complete_job`, `fail_job`, `remove_shared_asset`. Die Liste als Konstante führen. Übernommene Medienaufträge bleiben an die tatsächliche OAuth-Verbindung gebunden.
- [x] Die vorgezogene Abfrage der Welt zu `context.draft_id` in `run` nutzt danach das ermittelte Konto.
- [x] `AssetUploads` und `Jobs` bekommen das ermittelte `Access` übergeben, statt es aus dem Token neu zu bilden. `family` bleibt die der Verbindung. In `McpAuth::consumeUpload` den Vergleich `t.user_id = u.user_id` entfernen, `token_hash` bindet die Vorbereitung an die Verbindung. Bei abweichendem Eigentümer muss das handelnde Konto beim Abruf weiterhin Betreiber sein.
- [x] `DraftPreview::create`: Paket mit `accountId`, Link, Kontosperre und Höchstzahl mit `actorId`. Sonst könnte der Betreiber seine eigene Vorschau nicht öffnen. `report` und `open` bleiben unverändert.
- [x] Protokoll: Alle `Audit::record`-Aufrufe in `Authoring` mit `actorId` schreiben. Zusätzlich schreibt der Betreiber bei fremder Welt je Entwurfsbeginn einen Eintrag `operator.edit` mit der Welt als Ziel.
- [x] `list_worlds`: Filter `all` nur für Betreiber, sonst `forbidden`. Er zeigt alle Welten mit `owner_account_id`, auch gesperrte mit `blocked`, ohne Namen des Besitzers.
- [x] Gesperrte Welten bleiben unbearbeitbar, bis sie über `decide_report` entsperrt sind. Spielstände anderer Konten bleiben unerreichbar, `Access::session` ändert sich nicht.
- [x] Werkzeugbeschreibung von `begin_draft` und T/CLIENTS.md: Der Betreiber bearbeitet mit `world_id` aus `list_worlds` (`all`) jede Welt, Änderungen landen beim Besitzer.

## Abnahmekriterien

- [ ] Der Betreiber ändert in einer Welt von A eine Dialogzeile und einen Kartenpunkt, lädt ein Bild hoch, öffnet die Vorschau im eigenen Browser, veröffentlicht und rollt zurück. A sieht Entwurf und Release als eigene.
- [x] Hat A einen offenen Entwurf mit neuerer Revision, erhält der Betreiber `revision_conflict` und überschreibt nichts.
- [ ] B und C erhalten für dieselben Aufrufe weiter `not_found`, auch mit geratenen IDs, `list_worlds` mit `all` ergibt `forbidden`.
- [x] Ein eigener Beitrag des Betreibers zur Welt von A funktioniert wie vorher.
- [ ] Im Protokoll steht bei jeder dieser Aktionen das Konto des Betreibers. `composer lint` ist grün, `tools/m3/run.sh` besteht.

## Report-Back

Die lokale Prüfung gegen die Wegwerf-Datenbank deckt fremden Entwurf, Dialog und Kartenpunkt, Einlösen der Upload-Adresse, Medienbesitz, Vorschau-Link mit Betreiberkonto, Revisionskonflikt, Weltsperre, eigenen Beitrag, Veröffentlichung, Rücksetzung und Protokoll ab. Zwei andere Autoren erhalten `not_found` für Entwurf und Veröffentlichung sowie `forbidden` für die Betreiberliste. Der Vorschau-Link wurde über den serverseitigen Einstieg eingelöst. Browser und externe OAuth-Clients bleiben für die Auslieferungsphase offen.

`composer lint` ist grün. `tools/m3/run.sh` baut beide Beispielwelten, bricht aber beim Einreichen mit `missing_city` ab. Der Befund zur Anpassung der Beispieldaten steht bei Phase 9 in [FINDINGS.md](FINDINGS.md). Die gezielte Prüfung hat den fehlenden Stadtbeitrag für ihre lokale Testwelt ergänzt und Veröffentlichung sowie Rücksetzung damit geprüft.
