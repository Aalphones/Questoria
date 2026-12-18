# Chat-Clients mit Questoria verbinden

Questoria bietet Autorenwerkzeuge unter `https://questoria.info/mcp` an. Anmeldung und Rechte laufen über OAuth mit Zustimmungsseite; es gibt keinen Schlüssel zum Einfügen. Dieses Dokument beschreibt, wie ein Chat-Client angebunden wird und was er danach kann. Der Ablauf Entwurf → Prüfung → Veröffentlichung steht in [README.md](README.md#auf-dem-server-veröffentlichen), das Verhalten der Werkzeuge in `get_capabilities`.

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
5. Den angelegten Connector installieren beziehungsweise verbinden. ChatGPT öffnet die Zustimmungsseite von Questoria. Mit dem eigenen Spielerkonto anmelden.
6. Auf der Zustimmungsseite sind die Rechte vorausgewählt, die zum Bauen und Einreichen nötig sind (Inhalte lesen, Entwürfe schreiben, Vorschau, Einreichen). `release:publish` („Eingereichte Versionen für Spieler veröffentlichen“) ist nie vorausgewählt: für das Veröffentlichen anhaken. `release:rollback` nur anhaken, wenn ChatGPT auch zwischen veröffentlichten Versionen wechseln soll. Ebenso nie vorausgewählt: `world:share` und `world:share:revoke` (Welten mit einzelnen Konten teilen bzw. Freigaben widerrufen) sowie `community:publish` (Welt für alle angemeldeten Konten sichtbar machen). Vorausgewählt sind dagegen `contribution:create` und `contribution:submit` (Beiträge zu fremden Welten anlegen, einreichen und zurückziehen); eine ältere Verbindung bekommt sie erst nach erneutem Verbinden. Für Beiträge zu den eigenen Welten nie vorausgewählt: `contribution:review` (ansehen und entscheiden) und `contribution:merge` (angenommene Beiträge in einen eigenen Entwurf übernehmen).
7. Steht auf der Seite „Zugriff ohne erneute Anmeldung verlängern“ (`offline_access`), anhaken. Ohne dieses Recht verliert ChatGPT nach einer Stunde den Zugriff und der Connector muss neu verbunden werden. Die Zeile erscheint nur, wenn ChatGPT das Recht anfordert. Am 17.12.2026 hat ChatGPT es nicht angefordert; die Zeile fehlte.
8. „Zugriff erlauben“. Danach im Chat über das Auswahlmenü für Plugins oder Apps den Connector „Questoria“ aktivieren.

ChatGPT meldet sich mit der Rücksprungadresse `https://chatgpt.com/connector_platform_oauth_redirect` an (belegt 17.12.2026); sie steht in `MCP_HTTPS_REDIRECTS` in `deploy.env`. Meldet die Anmeldung trotzdem „Rücksprungadresse nicht zulässig“, steht die verwendete Adresse im Fehlerprotokoll des Servers und gehört dort ergänzt, mit einem Deploy des Backends.

**Neue Rechte erscheinen erst nach Neuanlage.** ChatGPT merkt sich die Rechteliste vom ersten Verbinden und fragt beim erneuten Anmelden nur diese an. Bietet der Server später neue Rechte an (etwa Veröffentlichen ab Phase 2), den Connector in ChatGPT löschen und neu anlegen; erneutes Anmelden allein reicht nicht. Prüfen lässt sich das im Chat mit `get_identity`.

Die Verbindung steht danach auf der Kontoseite „Verbundene Apps“ (Profilmenü) mit Name, Host, Rechten und letztem Zugriff und lässt sich dort trennen. Trennen widerruft auch die Verlängerung.

### Bestätigungen in ChatGPT

ChatGPT behandelt Werkzeuge ohne `readOnlyHint` als Schreibwerkzeuge und verlangt dafür standardmäßig eine Bestätigung im Chat; „Auswahl merken“ gilt nur für diese Unterhaltung. Questoria kennzeichnet alle lesenden Werkzeuge mit `readOnlyHint: true` und alle übrigen mit `readOnlyHint: false`. Beim Bauen einer Welt kommen daher viele Bestätigungen. Zulassen, das ist der gewollte Schutz.

### Was mit Dateien geht

- Ab dem Deploy von Phase 4 lassen sich mit `assets:write` [Medien hochladen oder importieren](ASSET_REQUIREMENTS.md). Bestehende Verbindungen dafür neu autorisieren. Ob ChatGPT Dateien aus dem Chat übergeben kann, bleibt in Phase 13 zu prüfen.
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

Medien (Hintergründe, Figurenbilder) fehlen in dieser Welt. Der Auftrag prüft den Weg Bauen → Prüfen → Einreichen → Veröffentlichen, nicht die Optik.
