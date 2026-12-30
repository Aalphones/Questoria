# Chat-Clients mit Questoria verbinden

Questoria bietet Autorenwerkzeuge unter `https://questoria.info/mcp` an. Anmeldung und Rechte laufen über OAuth mit Zustimmungsseite; es gibt keinen Schlüssel zum Einfügen. Dieses Dokument beschreibt, wie ein Chat-Client angebunden wird und was er danach kann. Der Ablauf Entwurf → Prüfung → Veröffentlichung steht in [README.md](README.md#auf-dem-server-veröffentlichen), das Verhalten der Werkzeuge in `get_capabilities`.

## Rechte für alle Clients

| Rolle | Wer | Per MCP |
|---|---|---|
| Betreiber | steht in `OPERATOR_USER_IDS` | alle Rechte, dazu Entwicklung bearbeiten und freigeben, Konten und Leitfäden verwalten, Meldungen entscheiden |
| Autor | so am Konto eingetragen | alle übrigen Rechte, darunter Vorschläge zur Weiterentwicklung lesen und einreichen |
| Spieler | so am Konto eingetragen | keine, spielt nur im Browser |

Verbinden können sich Betreiber und Autoren. Ein Spielerkonto bekommt „Dieses Konto darf nur spielen.“; der Betreiber ändert die Rolle auf der Seite „Nutzer“ und kann dort auch einzelne Rechte eines Autors abschalten. Beides gilt sofort für bestehende Verbindungen.

Ein verbundener Agent braucht das Repository nicht: Beim Verbinden bekommt er eine Anleitung zu seiner Rolle, `get_agent_guide` nennt ihm Rechte, mögliche Abläufe, offene Aufträge und die Anleitung je Thema (`bauen`, `entwicklung`, `verwaltung`). Die Texte sind die Leitfäden `mcp-start`, `ablauf`, `entwicklung` und `verwaltung`; der Betreiber ändert sie im Browser unter „Designregeln“ oder mit `save_guide`. Jede Zeile, die ein für den Aufrufer unsichtbares Werkzeug nennt, entfällt, in einer Überschrift der ganze Abschnitt.

Nach der Anmeldung zeigt Questoria alle Rechte, die das Konto nutzen darf, auch wenn die App weniger anfragt. „Zugriff erlauben“ aktiviert sie sofort, einschließlich Veröffentlichung und bei Betreibern Moderation. Unerwünschte Rechte danach unter „Verbundene Apps“ in [Mein Profil](https://questoria.info/profile) ausschalten.

Jede Zustimmung erzeugt eine eigene Verbindung. Die Schalter gelten je Verbindung ab dem nächsten Aufruf und bleiben bei der Verlängerung erhalten. Bestehende Verbindungen erhalten keine zusätzlichen Rechte; dafür die App neu verbinden. „Trennen“ widerruft den gesamten Zugang.

Verbindungen verlängern sich von selbst und enden erst nach 60 Tagen ohne Nutzung ([ADR-042](../../docs/decisions/042-verbindungen-bleiben-bestehen.md)).

| Aufgabe | Rechte |
|---|---|
| Welten, Schemata, Medien, Auftragsstatus und Leitfäden lesen | `content:read` |
| Beiträge aller spielbaren Welten zur gemeinsamen Stadt lesen (`get_city_overview`) | `content:read` |
| Profile, Lernergebnisse und den Lernzielkatalog lesen | `learning:read` |
| Lernziele anlegen und eigene ändern | `learning:write`, fremde und mitgelieferte Lernziele darf der Betreiber ändern |
| Eigene Entwürfe erstellen und ändern | zusätzlich `draft:write` |
| Medien hochladen, importieren oder beauftragen | zusätzlich `assets:write` |
| Entwürfe im Spiel ansehen und Vorschau-Berichte lesen | zusätzlich `preview:read` |
| Spielkonzepte lesen oder schreiben, auch ohne Welt | `concept:read` bzw. `concept:write` |
| Änderungen an Leitfäden vorschlagen und eigene Vorschläge ansehen | `guide:propose` |
| Zur Prüfung einreichen und anschließend veröffentlichen | `release:submit` und für die Aktivierung ausdrücklich `release:publish` |
| Zurückrollen, teilen, Freigaben widerrufen oder Community-Sichtbarkeit ändern | je nach Aktion `release:rollback`, `world:share`, `world:share:revoke` oder `community:publish` |
| Beiträge anlegen und einreichen | `contribution:create`, `contribution:submit` und für die Bearbeitung die passenden Entwurfs- und Medienrechte |
| Beiträge zur eigenen Welt prüfen und übernehmen | `contribution:review` bzw. `contribution:merge` |
| Eigene Aufträge abholen und abliefern | `jobs:work` auf der Verbindung des Abholers |
| Welten melden oder Meldungen bearbeiten | `world:report` bzw. `moderation:decide` für Betreiber |
| Vorschläge und Aufträge zur Weiterentwicklung lesen (`list_proposals`, `list_jobs` mit `area` `development`, `get_job_status`, `development` in `get_concept`) | `development:read` |
| Eigenes Spielkonzept als Vorschlag einreichen (`submit_proposal`) | `development:propose` |
| Entwicklungsaufträge übernehmen, planen und abliefern (`claim_job`, `heartbeat_job`, `submit_plan`, `complete_job`, `fail_job`) sowie Vorschläge entscheiden (`review_proposal`), Aufträge anlegen (`submit_job`) und verwalten (`review_job`) | `development:work` bzw. `development:approve`, nur für Betreiber |
| Konten anlegen, ändern, löschen und das Protokoll lesen (`list_users`, `get_user`, `create_user`, `update_user`, `delete_user`, `list_audit_events`) | `users:manage`, nur für Betreiber |
| Leitfäden ändern, ausblenden und Vorschläge entscheiden (`save_guide`, `archive_guide`, `decide_guide_proposal`) | `guide:manage`, nur für Betreiber |
| Eigenes Profil und eigene Verbindungen verwalten (`update_profile`, `list_connections`, `set_connection_permission`, `disconnect_connection`) | `content:read`, fremde Konten nur mit `users:manage` |

## Fremde Welten als Betreiber bearbeiten

`list_worlds` mit `filter: "all"` liefert `world_id`, `owner_account_id`, `active_release_id` und `blocked`. Für einen neuen Entwurf die `world_id` und den gewünschten Release als `base_release` an `begin_draft` übergeben. Für einen bestehenden Entwurf dessen `draft_id` und aktuelle Revision verwenden. Änderungen und Veröffentlichungen gehören dem Besitzer der Welt. Die Vorschau öffnet sich im Browser mit dem Betreiberkonto. Gesperrte Welten lassen sich nach der Entsperrung über `decide_report` bearbeiten. Alle Werkzeuge erfordern die jeweiligen OAuth-Rechte der Verbindung.

## Lernergebnisse auswerten

Ein Autor sieht sein eigenes Profil, der Betreiber sieht alle Profile. `list_learners` nennt Profil- und Kontonummern. `get_learning_results` liefert eine Zusammenfassung oder einzelne Antworten mit Aufgabenherkunft, Modus und Audiofehlern. Die Laufzahlen beziehen sich auf alle in der gewählten Welt und Zeitspanne begonnenen Läufe. Der Schritt eines offenen Laufs ist der letzte protokollierte bewertete Schritt.

Beispielauftrag für den vollständigen Ablauf: „Werte Profil 7 aus und passe die Matheaufgaben an.“ Die Anleitung steht in `get_guide` unter `lernaufgaben` und braucht `content:read`. Für das Hinterlegen angepasster Aufgaben müssen die Aufgabensatz-Werkzeuge verfügbar sein. Bestehende Verbindungen erhalten neue Rechte über eine erneute OAuth-Zustimmung.

## Eigene Medien ansehen und anhören

`get_asset` mit `preview: true` (Recht `preview:read`) zeigt ein Medium der eigenen Welt ohne Auftrag und ohne etwas zu ändern: `{"asset_id": "….png", "context": {"draft_id": "…"}, "preview": true}`. Bilder kommen verkleinert (längste Seite 768, Transparenz bleibt) direkt in der Antwort, `width` und `height` nennen das Original. `url` führt 600 Sekunden lang auf die Originaldatei, auch für Ton. Wer die Adresse kennt, kann die Datei in dieser Zeit laden.

## Vom Telefon entscheiden, am Rechner bauen

Beide Seiten arbeiten mit demselben Server und demselben Betreiberkonto ([ADR-055](../../docs/decisions/055-eine-auftragswarteschlange.md)).

1. **Vorschlagen, egal wo:** Ein Autor oder der Betreiber legt mit `save_concept` ein Konzept an und reicht es mit `submit_proposal` ein.
2. **Annehmen, am Telefon:** `list_proposals`, `get_concept`, dann `review_proposal` mit `accept` oder `reject`. Annehmen legt einen Planauftrag an.
3. **Planen, am Rechner:** Ein Agent mit dem Repository übernimmt ihn mit `claim_job` (optional `job_id`, um gezielt einen offenen Entwicklungsauftrag passenden Typs zu übernehmen; bei Fehler kein Ersatzauftrag), schreibt den Plan und reicht die Aufträge mit `submit_plan` ein.
4. **Bauen, am Rechner:** `claim_job` (optional `job_id` für gezielte Übernahme), bei langer Arbeit `heartbeat_job`, am Ende `complete_job` mit `result.summary`. Der Auftrag ist damit fertig.

Der Server startet keinen Agenten. Am Rechner beginnt die Arbeit erst, wenn dort jemand dem Agenten den Auftrag gibt, offene Aufträge abzuholen.

## ChatGPT

Stand der Anbieter-Doku: 17.12.2026, beide Seiten nur als Momentaufnahme gelesen. Ein eigener Versuch am 17.12.2026 hat Verbinden und Anmelden bestätigt und Werkzeugaufrufe über sieben Minuten; Einreichen und Veröffentlichen aus ChatGPT sind noch nicht belegt (siehe „Was mit Dateien geht“).

### Voraussetzung: Kontoart

Die Anbieter-Seiten widersprechen sich nicht ausdrücklich, sind aber unvollständig:

- Hilfeartikel (https://help.openai.com/en/articles/12584461-developer-mode-and-full-mcp-connectors-in-chatgpt): „full MCP support are available for ChatGPT Business and Enterprise/Edu customers on ChatGPT web“. Plus, Pro und Free nennt er nicht, auch nicht als ausgeschlossen. Bei Business können nur Administratoren und Eigentümer eigene MCP-Server anlegen.
- Developer-Leitfaden (https://developers.openai.com/api/docs/guides/developer-mode): nennt keine Kontoarten und verweist darauf, dass Workspace-Berechtigungen und Sicherheitsbeschränkungen gelten.

Ob ein privates Plus- oder Pro-Konto Schreibwerkzeuge anlegen darf, steht in keiner Quelle. Scheitert das Anlegen, die Fehlermeldung wörtlich festhalten und mit Kontoart und Datum melden.

### Verbinden

1. ChatGPT im Browser öffnen (die Anbieter-Doku nennt nur die Webversion).
2. Developer Mode einschalten, falls ChatGPT ihn verlangt (Einstellungen → Apps → Erweitert). Der Hilfeartikel sagt, dass man ihn nicht zuerst einschalten muss; der Menüpfad steht in keiner der beiden Quellen und kann abweichen.
3. Einen eigenen MCP-Server anlegen: Plugins (https://chatgpt.com/plugins) → Plus-Knopf → „Add custom MCP server“. Alternativ der ältere Weg über Workspace-Einstellungen → Apps → Create.
4. Name frei wählen, zum Beispiel „Questoria“. Server-URL `https://questoria.info/mcp`. Authentifizierung `OAuth`, keine statischen Zugangsdaten eintragen. Den Risikohinweis mit „I understand and want to continue“ bestätigen und anlegen.
5. Den angelegten Connector installieren beziehungsweise verbinden. ChatGPT öffnet die Zustimmungsseite von Questoria. Mit dem eigenen Konto anmelden, das Autor oder Betreiber sein muss.
6. Die angezeigten Rechte anhand der Tabelle prüfen.
7. „Zugriff erlauben“. Danach im Chat über das Auswahlmenü für Plugins oder Apps den Connector „Questoria“ aktivieren.

ChatGPT meldet sich mit der Rücksprungadresse `https://chatgpt.com/connector_platform_oauth_redirect` an (belegt 17.12.2026); sie steht in `MCP_HTTPS_REDIRECTS` in `deploy.env`. Meldet die Anmeldung trotzdem „Rücksprungadresse nicht zulässig“, steht die verwendete Adresse im Fehlerprotokoll des Servers und gehört dort ergänzt, mit einem Deploy des Backends.

**Neue Rechte gibt es durch erneutes Verbinden.** ChatGPT merkt sich die Rechteliste vom ersten Verbinden, Questoria bietet trotzdem alle Rechte des Kontos an. Der Connector muss dafür nicht gelöscht werden. Mit ChatGPT selbst ist das noch nicht belegt; prüfen lässt es sich im Chat mit `get_identity`.

Die Verbindung steht danach unter „Verbundene Apps“ in „Mein Profil“ mit Name, Host, Rechten und letztem Zugriff und lässt sich dort trennen.

### Bestätigungen in ChatGPT

ChatGPT behandelt Werkzeuge ohne `readOnlyHint` als Schreibwerkzeuge und verlangt dafür standardmäßig eine Bestätigung im Chat; „Auswahl merken“ gilt nur für diese Unterhaltung. Questoria kennzeichnet alle lesenden Werkzeuge mit `readOnlyHint: true` und alle übrigen mit `readOnlyHint: false`. Beim Bauen einer Welt kommen daher viele Bestätigungen. Zulassen, das ist der gewollte Schutz.

### Was mit Dateien geht

- Der Server unterstützt mit `assets:write` [Upload, HTTPS-Import und Medienaufträge](ASSET_REQUIREMENTS.md). Fehlt einer älteren Verbindung das Recht, die App neu verbinden. Die Questoria-Werkzeuge deklarieren derzeit keinen ChatGPT-Dateiparameter über `_meta["openai/fileParams"]`. Inline-Upload und Medienaufträge mit diesem Konto sind Gegenstand der Probe in Phase 14.
- Vor dem Einreichen alle Pflichtbilder der Welt registrieren und ihre IDs im Entwurf verwenden. Fehlende Medien meldet `validate_draft` als `invalid_asset`.

### Beispielauftrag

Diesen Auftrag in einem neuen Chat mit aktiviertem Connector geben:

```
Baue mit dem Connector „Questoria“ eine kleine Welt und veröffentliche sie.

1. Rufe get_identity und get_capabilities auf und nenne mir meine erteilten Rechte. Fehlt draft:write oder release:submit, brich ab und sage es.
2. Rufe get_schema für Welt, Gebiet und Mission ab und halte dich genau an die Felder.
3. Lege mit begin_draft eine neue Welt an. Thema: ein kleiner Leuchtturm auf einer Insel, Leseniveau Klasse 1. Gib der Welt einen art_style: ein englischer Satz, der den Bildstil festlegt (zum Beispiel „soft watercolor children's book illustration, warm pastel colors, gentle light“).
4. Fülle sie mit create_world, lege ein Gebiet („Der Leuchtturm“) mit upsert_area an und eine Mission mit zwei, drei kurzen Ereignissen mit upsert_mission. Bündele zusammengehörige Änderungen mit apply_changes und gib die erwartete Revision immer mit.
5. Rufe validate_draft mit level „full“ auf. Behebe jeden Blocker und wiederhole, bis es null Blocker gibt. Zeig mir die Warnungen.
6. Rufe get_draft_diff auf und fasse die Änderungen kurz zusammen.
7. Reiche mit submit_for_review ein (validation_hash aus der letzten Prüfung, kurze Zusammenfassung). Nenne mir review_id und Revision.
8. Warte auf mein „Ja“, dann rufe publish_release mit review_id, approved_revision und einem neuen idempotency_key auf. Nenne mir die release_id.

Erfinde keine Werte. Meldet ein Werkzeug einen Fehler, gib mir die Meldung wörtlich wieder.
```

Vor Schritt 5 die Pflichtmedien bereitstellen und im Entwurf referenzieren. Für einen reinen Entwurfsdurchlauf nach Schritt 4 aufhören, bis die Medien vorliegen.

## claude.ai

1. In claude.ai „Connectors“ öffnen, „Add“ und dann „Add custom connector“ wählen. Name `Questoria`, URL `https://questoria.info/mcp`. OAuth mit automatischer Registrierung (DCR) verwenden, falls Claude nach der Registrierungsart fragt.
2. „Connect“ wählen, bei Questoria anmelden, die angezeigten Rechte prüfen und „Zugriff erlauben“ bestätigen.
3. Im Chat über `+` → „Connectors“ Questoria aktivieren. Anbieteranleitung mit den abweichenden Schritten für Team- und Enterprise-Konten. [Claude Help Center](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)

Ist die Rücksprungadresse abgelehnt worden, protokolliert das Backend den Host und Pfad. Der Betreiber gleicht die registrierte Adresse mit der Anbieter-Doku ab, ergänzt die genaue HTTPS-Adresse in `MCP_HTTPS_REDIRECTS` in `deploy.env` und führt im Projektordner unter Windows `deploy.cmd backend` aus. Anschließend den Connector erneut verbinden.

**Dateien.** Für kleine Bilder unterstützt Questoria `finalize_asset_upload` mit `content_base64`, sofern der Client die exakten Bytes bereitstellen kann. Die Übergabe aus dem claude.ai-Chat und der Bildauftrag sind Gegenstand der Probe in Phase 14. Bei fehlendem Dateizugriff kommt ein [Medienauftrag](README.md#bilder-und-sprachzeilen-beauftragen) oder Upload aus einer CLI infrage.

## Codex CLI

1. In einem Terminal mit installierter Codex CLI den Remote-Server hinzufügen. Ist `questoria` mit dieser Adresse bereits in `codex mcp list` vorhanden, den Eintrag weiterverwenden.

   ```text
   codex mcp add questoria --url https://questoria.info/mcp
   ```

2. Falls der Client eine Anmeldung verlangt, `codex mcp login questoria` ausführen und die Questoria-Zustimmung im Browser abschließen. `codex mcp list` zeigt die Konfiguration. In einer laufenden Codex-Sitzung `/mcp` für den Status verwenden. [Codex-Dokumentation](https://developers.openai.com/codex/mcp)

**Dateien.** Eine für Codex lesbare lokale Datei kann per HTTP PUT an die Einmaladresse aus `prepare_asset_upload` übertragen werden, sofern der Shell-Aufruf Netzwerkzugriff hat. Bis 256 KiB unterstützt das Werkzeug alternativ die Inline-Übergabe. Die Serverprobe folgt in Phase 14. [Upload-Ablauf](ASSET_REQUIREMENTS.md)

## Claude Code

1. Mit installierter Claude Code CLI im Projektordner den Remote-Server hinzufügen. Wenn `claude mcp list` bereits `questoria` mit der Remote-Adresse zeigt, den vorhandenen Eintrag weiterverwenden.

   ```text
   claude mcp add --transport http --scope local questoria https://questoria.info/mcp
   ```

2. Claude Code im Projektordner öffnen. In `/mcp` `questoria` auswählen, „Authenticate“ wählen und den Zugriff im Questoria-Browserfenster erlauben. `/mcp` zeigt den Verbindungsstatus. In CLI-Versionen mit `claude mcp login` kann die Anmeldung auch mit `claude mcp login questoria` gestartet werden. [Claude Code Docs](https://code.claude.com/docs/en/mcp)

**Dateien.** Für lesbare lokale Dateien stehen dieselben PUT- und Inline-Wege wie bei Codex CLI bereit. Aufträge mit Referenzmedien kann Claude Code übernehmen, wenn es Zugriff auf die Originaldateien und `jobs:work` hat. Ein lokaler Dateipfad ist kein MCP-Upload. [Aufträge](README.md#bilder-und-sprachzeilen-beauftragen)
