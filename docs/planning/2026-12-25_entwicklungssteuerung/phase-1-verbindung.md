# Phase 1 · Verbindungen bleiben bestehen

Vorgezogen aus den [persönlichen Aufgaben](../2026-12-22_persoenliche-aufgaben/phase-1-verbindung.md); diese Datei ist die gültige Fassung.

## Kontext

[Kontrakt](README.md) · B/OAuth/{GrantService,Consent,Discovery,Connections}.php, B/Auth/{McpAuth,Scopes}.php, T/CLIENTS.md, `tools/worker/connection.mjs`, `tools/m2/probes/lib.mjs`. Vorbild: `C:\Users\sasch\develop\Tresor\app\src\OAuth\TokenIssuer.php` (`exchangeCode`, `refresh`) und `app/config.php` (`access_seconds` 3600, `refresh_seconds` 5184000, `grace_seconds` 30).

Heute gibt `GrantService::exchange` nur dann ein Refresh-Token aus, wenn der Client `offline_access` anfordert. ChatGPT fordert es nicht an und verliert nach einer Stunde den Zugriff. Außerdem bietet die Zustimmungsseite nur angeforderte Rechte an, deshalb muss man den Connector für neue Rechte löschen und neu anlegen.

## Umsetzung

- [ ] `GrantService::exchange`: immer ein Refresh-Token ausgeben, Laufzeit 5184000 Sekunden, bei jeder Erneuerung neu. `offline_access` aus der gespeicherten Rechteliste nehmen. Die Prüfung der leeren Rechteliste bleibt.
- [ ] `GrantService::rotate`: beim Einlösen `revoked = 1` und `expires_at = LEAST(expires_at, UTC_TIMESTAMP() + INTERVAL 30 SECOND)`. Wird ein eingelöstes Token innerhalb dieser 30 Sekunden erneut vorgelegt, ein neues Paar ausgeben und die übrigen Refresh-Tokens derselben `family` widerrufen; danach greift `rejectReuse` wie bisher. Dafür den Filter `expires_at > UTC_TIMESTAMP()` aus der Abfrage nehmen und den Ablauf im Code prüfen. Grund: Chat und geplanter Lauf erneuern gleichzeitig.
- [ ] `Consent`: Zeile und Beschriftung zu `offline_access` entfernen. Das Wort in der Anfrage weiter annehmen und ignorieren. `Discovery` nennt es weiter unter `scopes_supported`.
- [ ] `Consent::choose` und `decide`: nach der Anmeldung alle Rechte anbieten, die `Scopes::allowed($user, Scopes::available())` liefert. Die erteilte Liste an der Anfrage speichern, damit `transition` sie übernimmt.
- [ ] `Connections`: die Sonderfälle zu `offline_access` entfernen.
- [ ] `tools/worker/connection.mjs` und `tools/m2/probes/lib.mjs`: Anforderung und Prüfung von `offline_access` entfernen, wo sie den Ablauf steuern.
- [ ] T/CLIENTS.md und `tools/worker/README.md` auf das neue Verhalten kürzen. ADR `docs/decisions/042-verbindungen-bleiben-bestehen.md` anlegen (die Nummer ist dafür reserviert).

## Abnahmekriterien

- [ ] Eine Anmeldung ohne `offline_access` liefert `refresh_token`; die Zustimmungsseite zeigt keine Verlängerung.
- [ ] Zwei gleichzeitige Erneuerungen mit demselben Token beenden die Verbindung nicht; dieselbe Erneuerung nach 31 Sekunden beendet sie. Lokal mit zwei Aufrufen belegen.
- [ ] „Verbundene Apps“ trennt weiterhin beide Tokens.
- [ ] `composer lint` ist grün.

## Report-Back
