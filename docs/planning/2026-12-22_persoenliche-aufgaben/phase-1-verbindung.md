# Phase 1 · Verbindungen bleiben ohne Zusatzwahl bestehen

## Kontext

[Kontrakt](README.md) · B/OAuth/{GrantService,Consent,Discovery,Connections}.php, B/Auth/{McpAuth,Scopes}.php, T/CLIENTS.md, `tools/worker/connection.mjs`, `tools/m2/probes/lib.mjs`. Vorbild im Nachbarprojekt: `C:\Users\sasch\develop\Tresor\app\src\OAuth\TokenIssuer.php` (`exchangeCode`, `refresh`) und `app/config.php` (`access_seconds` 3600, `refresh_seconds` 5184000, `grace_seconds` 30).

Heute gibt `GrantService::exchange` nur dann ein Refresh-Token aus, wenn der Client `offline_access` anfordert und der Nutzer „Zugriff ohne erneute Anmeldung verlängern“ anhakt. ChatGPT fordert es nicht an und verliert nach einer Stunde den Zugriff. In Tresor, Garage und Blog bekommt jede App ein Refresh-Token, eine Wahl gibt es dort nicht. Genau so wird es hier.

## Umsetzung

- [ ] `GrantService::exchange`: immer ein Refresh-Token ausgeben, Laufzeit 5184000 Sekunden, bei jeder Erneuerung neu. `offline_access` aus der gespeicherten Rechteliste herausnehmen. Die Prüfung der leeren Rechteliste bleibt.
- [ ] `GrantService::rotate`: beim Einlösen `revoked = 1` und `expires_at = LEAST(expires_at, UTC_TIMESTAMP() + INTERVAL 30 SECOND)` setzen. Wird ein bereits eingelöstes Token innerhalb dieser 30 Sekunden erneut vorgelegt, ein neues Paar ausgeben und die übrigen Refresh-Tokens derselben `family` widerrufen. Danach greift `rejectReuse` wie bisher. Dafür den Filter `expires_at > UTC_TIMESTAMP()` aus der Abfrage nehmen und den Ablauf im Code prüfen. Grund: Chat und geplanter Lauf erneuern gleichzeitig, heute würde das die Verbindung beenden.
- [ ] `Consent`: Zeile und Beschriftung zu `offline_access` entfernen. Das Wort in der Anfrage weiter annehmen und ignorieren, damit Clients und Worker nicht mit `invalid_scope` scheitern. `Discovery` nennt es wie die Nachbarprojekte weiter unter `scopes_supported`.
- [ ] `Consent::choose` und `decide`: nach der Anmeldung alle Rechte anbieten, die `Scopes::allowed($user, Scopes::available())` liefert, nicht nur die angeforderten. Vorausgewählt bleibt `Scopes::PRESELECTED`. Die erteilte Liste an der Anfrage speichern, damit `transition` sie wie heute übernimmt. Damit reicht bei neuen Rechten erneutes Verbinden, der Connector muss nicht gelöscht werden.
- [ ] `tools/worker/connection.mjs` und `tools/m2/probes/lib.mjs`: Anforderung und Prüfung von `offline_access` entfernen, wo sie den Ablauf steuern.
- [ ] T/CLIENTS.md und `tools/worker/README.md`: alle Absätze zur Verlängerung und den Hinweis „Neue Rechte erscheinen erst nach Neuanlage“ auf das neue Verhalten kürzen. ADR-042 „Verbindungen bleiben bestehen“ (zehn Zeilen) anlegen.

## Abnahmekriterien

- [ ] Lokal: Eine Anmeldung ohne `offline_access` liefert `refresh_token`. Die Zustimmungsseite zeigt keine Verlängerung.
- [ ] Zwei gleichzeitige Erneuerungen mit demselben Token beenden die Verbindung nicht. Dieselbe Erneuerung nach 31 Sekunden beendet sie.
- [ ] „Verbundene Apps“ trennt weiterhin beide Tokens. Eine Verbindung mit wenigen angeforderten Rechten kann auf der Seite weitere erhalten, `get_identity` zeigt sie.
- [ ] `composer lint` ist grün.

## Report-Back
