# ADR-028 — Account als Mandant, ein Owner je Welt, Beiträge nur mit Owner-Zustimmung

**Datum:** 15.12.2026 · **Status:** angenommen

**Vorgänger:** ergänzt [ADR-008](008-zugang-und-sitzung.md) (ein Account je Installation, Profile darunter) um Mandanten, Besitz und Beiträge. Setzt [ADR-026](026-produktmodell-creator-plattform.md) und [ADR-027](027-autorenebene-php-mcp-auf-strato.md) voraus. Quelle: Masterplan §§ 1.4, 3.4, 5.6, 5.8. Masterplan § 5.6 verlangt diese Entscheidung ausdrücklich in M0: keine zwei unabhängigen Rechte-Wahrheiten.

## Kontext

Bisher gibt es genau eine Rechte-Ebene: Wer angemeldet ist, sieht alles. Mit eigenen Welten pro Account und Beiträgen zu fremden Welten braucht jede Lese- und Schreiboperation eine Antwort auf „gehört das diesem Account, oder hat er ein Recht darauf?“. Diese Antwort muss vom Server kommen; ein Agent kann jede ID, jeden Pfad und jedes `owner_id` frei in einen Aufruf schreiben.

## Betrachtete Optionen

1. **Rechte im Authoring-Dienst, Projektion nach PHP für die Auslieferung (Masterplan-Vorschlag mit Node-Dienst).** Zwei Speicher, die nach jeder Freigabe und jedem Widerruf synchron sein müssen; ein verpasster Abgleich liefert eine gesperrte Welt weiter aus. Mit ADR-027 entfällt der zweite Dienst ohnehin. Verworfen.
2. **Beiträge als direkte Schreibrechte für Mitwirkende auf der fremden Welt.** Einfacher, aber jede Änderung landet ohne Prüfung im Entwurf des Owners, und zwei Agenten überschreiben einander. Verworfen (Masterplan § 1.4).
3. **Eine Rechte-Wahrheit in MySQL, Besitz je Objekt, Beiträge als isolierte Änderungsvorschläge.** Gewählt.

## Entscheidung

**Einzige Rechte-Wahrheit ist die MySQL-Datenbank des Backends.** MCP-Werkzeuge, Spieler-API und Auslieferung ([ADR-029](029-geschuetzte-auslieferung.md)) fragen dieselben Tabellen.

**Account = Mandant.** Jeder reguläre Account kann eigene Welten anlegen. Eine Welt hat genau einen Owner; Teams, Eigentumsübertragung und gemeinsames Live-Editieren bleiben später. IDs erzeugt der Server, global eindeutig bzw. weltbezogen; Slugs dürfen sich zwischen Welten wiederholen.

**Entitäten** (logisches Modell, nicht zwingend je eine Tabelle), aus Masterplan § 3.4:

| Entität | Schlüssel / Verantwortung |
|---|---|
| Account | Login, Rollen, Scopes, Quoten, Moderationsstatus |
| World | globale `world_id`, Owner, Slug, Status, aktive Release-ID, Sichtbarkeit, Beitragsrichtlinie und deren Revision |
| WorldGrant | `world_id`, Zielaccount, `play`, Status; für private Releases |
| Draft | Welt, Basisrelease, Revision, Ersteller, Workspace-Rechte, Status |
| Contribution | `contribution_id`, Welt, Basisrelease, Contributor, isolierter Draft, Diff, Prüfhash, Lizenz- und Credit-Angaben, Status |
| ContributionDecision | Owner, Beitrag, exakte Revision bzw. Diff-Hash, Entscheidung, Begründung, Zeit, Zielrevision |
| Release | unveränderliches Manifest, Vorgänger, Schema- und Engine-Version, Autoren- und Beitragsreferenzen, Freigabe- und Moderationsstatus |
| Asset | Besitzer, erlaubter Nutzungsbereich, Hash, Rollen, Herkunft, Lizenz, Status |
| Job | Account, Welt, Draft-Revision, Typ, Budget, Status, Ergebnis-Verweise |
| PlayerState | Profil + `world_id`, eigene Basis und Wirtschaft, Release- und Zustandsrevision |
| ModerationCase | Meldung, betroffener Release/Asset/Account, Status, protokollierte Entscheidung |

**Rollen sind weltbezogen:**

| Aktion | Spieler | Contributor | Owner | Operator |
|---|---|---|---|---|
| Community-Release spielen | ja | ja | ja | ja (als Spieler) |
| Eigenen Spielstand bearbeiten | ja | ja | ja | nur eigenen |
| Veröffentlichten Stand als Beitragsbasis lesen | veröffentlichte Infos | erlaubte Autorendefinitionen | ja | nur zweckgebunden |
| Isolierten Beitragsentwurf bearbeiten/einreichen | nein | eigenen | eigenen, eingereichte Vorschau lesen | eigenen |
| Beitrag genehmigen/übernehmen | nein | nein | nur eigene Welt | im Besitzkontext der Welt gemäß [ADR-063](063-betreiber-handelt-als-besitzer.md) |
| Release veröffentlichen | nein | nein für fremde Welt | eigene Welt | im Besitzkontext der Welt gemäß [ADR-063](063-betreiber-handelt-als-besitzer.md) |
| Welt sperren / Rechtefall | melden | melden | eigene Welt zurückziehen | protokollierte Moderation |

**Rechte kommen aus dem Objekt, nie aus dem Aufruf.** Jeder Zugriff wird serverseitig aus Objektbesitz bzw. Grant entschieden, zusätzlich zu den Scopes des Tokens. Ein vom Agenten geliefertes `owner_id`, ein Pfad oder Anzeigename entscheidet nie etwas. Fremde Objekte antworten wie nicht vorhandene, damit geratene IDs nichts verraten.

**Beiträge** sind isolierte Änderungsvorschläge auf einem unveränderlichen veröffentlichten Release, mit eigenem Entwurf. Die Übernahme erfordert die Zustimmung des Owners oder des Betreibers im Besitzkontext zu einer exakten Revision. Jede spätere Änderung macht die Zustimmung ungültig. Eine technische Prüfung oder ein Agenten-Urteil ist nie Owner-Zustimmung. Übernahme erzeugt einen neuen Owner-Entwurf, noch kein Release. Der Contributor wird genannt, erhält aber kein Eigentum an der Welt, keinen Zugriff auf private Entwürfe des Owners und keinen auf fremde Spielstände. Kein Owner sieht je Spielstände anderer Accounts.

**Testmodell — verbindliche Abnahme-Fixture ab M1:**

| Account | Rolle | Spielerprofil |
|---|---|---|
| A | Owner von Welt 1 | eines |
| B | Contributor zu Welt 1, Owner von Welt 2 | eines |
| C | nur Spieler | eines |

Welt 1 und Welt 2 tragen denselben Slug. Jede Lese- und Schreiboperation (auch Listen, Suche, Hashes, Revisions- und Fehlerausgaben) wird gegen diese drei Accounts geprüft, auch mit geratenen IDs und manipuliertem `owner_id`.

**Migration aus dem bestehenden Login.** Bestehende Zeilen in `users` werden Accounts, die Tabelle bleibt. Zeilen in `player_profiles` bleiben persönliche Spielidentitäten eines Accounts — keine Kinderkonten als Produktannahme mehr.

## Konsequenzen

- Jede neue Tabelle für Welten, Entwürfe, Assets und Releases trägt Owner bzw. Bezug zur Welt von Anfang an; nichts wird an globale Pfade nachträglich angehängt.
- Asset-Rechte: Spielen gewährt die Auslieferung der Medien eines Releases, keine Remix-Rechte. Neue Assets eines Beitrags bleiben beim Contributor, die Einreichung erteilt die Nutzungsfreigabe für genau diese Welt. Hash-Deduplikation darf nicht verraten, dass ein fremdes privates Asset existiert.
- Agent-Tokens sind widerrufbar, kurzlebig und an einen Account gebunden; Review- und Merge-Scopes gehen nie an automatisierte Tagesläufe.
- **Rückweg:** Beiträge lassen sich abschalten (`contributions_enabled` je Welt bzw. plattformweit), ohne das Besitzmodell zu ändern. Ein Rückfall auf „alle sehen alles“ wäre nur vor M2 ohne fremde Welten vertretbar.
