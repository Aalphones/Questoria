# Phase 1 · Verbindungen bleiben bestehen

Vorgezogen aus den [persönlichen Aufgaben](../../../planning/2026-12-22_persoenliche-aufgaben/phase-1-verbindung.md); diese Datei ist die gültige Fassung.

## Kontext

[Kontrakt](README.md) · B/OAuth/{GrantService,Consent,Discovery,Connections}.php, B/Auth/{McpAuth,Scopes}.php, T/CLIENTS.md, `tools/worker/connection.mjs`, `tools/m2/probes/lib.mjs`. Vorbild: `C:\Users\sasch\develop\Tresor\app\src\OAuth\TokenIssuer.php` (`exchangeCode`, `refresh`) und `app/config.php` (`access_seconds` 3600, `refresh_seconds` 5184000, `grace_seconds` 30).

Heute gibt `GrantService::exchange` nur dann ein Refresh-Token aus, wenn der Client `offline_access` anfordert. ChatGPT fordert es nicht an und verliert nach einer Stunde den Zugriff. Außerdem bietet die Zustimmungsseite nur angeforderte Rechte an, deshalb muss man den Connector für neue Rechte löschen und neu anlegen.

## Umsetzung

- [x] `GrantService::exchange`: immer ein Refresh-Token ausgeben, Laufzeit 5184000 Sekunden, bei jeder Erneuerung neu. `offline_access` aus der gespeicherten Rechteliste nehmen. Die Prüfung der leeren Rechteliste bleibt.
- [x] `GrantService::rotate`: beim Einlösen `revoked = 1` und `expires_at = LEAST(expires_at, UTC_TIMESTAMP() + INTERVAL 30 SECOND)`. Wird ein eingelöstes Token innerhalb dieser 30 Sekunden erneut vorgelegt, ein neues Paar ausgeben und die übrigen Refresh-Tokens derselben `family` widerrufen; danach greift `rejectReuse` wie bisher. Dafür den Filter `expires_at > UTC_TIMESTAMP()` aus der Abfrage nehmen und den Ablauf im Code prüfen. Grund: Chat und geplanter Lauf erneuern gleichzeitig.
- [x] `Consent`: Zeile und Beschriftung zu `offline_access` entfernen. Das Wort in der Anfrage weiter annehmen und ignorieren. `Discovery` nennt es weiter unter `scopes_supported`.
- [x] `Consent::choose` und `decide`: nach der Anmeldung alle Rechte anbieten, die `Scopes::allowed($user, Scopes::available())` liefert. Die erteilte Liste an der Anfrage speichern, damit `transition` sie übernimmt.
- [x] `Connections`: die Sonderfälle zu `offline_access` entfernen.
- [x] `tools/worker/connection.mjs` und `tools/m2/probes/lib.mjs`: Anforderung und Prüfung von `offline_access` entfernen, wo sie den Ablauf steuern.
- [x] T/CLIENTS.md und `tools/worker/README.md` auf das neue Verhalten kürzen. ADR `docs/decisions/042-verbindungen-bleiben-bestehen.md` anlegen (die Nummer ist dafür reserviert).

## Abnahmekriterien

- [x] Eine Anmeldung ohne `offline_access` liefert `refresh_token`; die Zustimmungsseite zeigt keine Verlängerung.
- [x] Zwei gleichzeitige Erneuerungen mit demselben Token beenden die Verbindung nicht; dieselbe Erneuerung nach 31 Sekunden beendet sie. Lokal mit zwei Aufrufen belegen.
- [x] „Verbundene Apps“ trennt weiterhin beide Tokens.
- [x] `composer lint` ist grün.

## Report-Back

Umgesetzt am 25.12.2026, nicht ausgeliefert.

**Belegt:** 25 Proben gegen eine frische lokale MySQL-Datenbank mit allen Migrationen, darunter alle Abnahmekriterien. Gleichzeitige Erneuerungen liefen fünfmal über zwei PHP-Prozesse, beide Aufrufe bekamen ein Paar, danach galt genau ein Refresh-Token. Nach 31 Sekunden endet die Verbindung. Trennen, Widerruf und Kontosperre wirken auch in den 30 Sekunden. `tools/check.ps1` ist grün. **Nicht belegt:** MariaDB auf questoria.info, ChatGPT, claude.ai, der Worker und die Proben unter `tools/m2/probes/` gegen den Server; das gehört zu Phase 8.

**Abweichungen vom Plan:**

- Die 30 Sekunden gelten nur, solange die Verbindung noch ein gültiges Refresh-Token hat. Sonst hätte ein eben eingelöstes Token eine getrennte Verbindung wiederbelebt.
- Auf der Kontoseite sind Hinweis und Schalter zur Verlängerung entfallen.
- `login.mjs` und `m1-access.mjs` mussten mit: Weil die Zustimmung immer alle Rechte erteilt, schalten die Proben überflüssige Rechte danach ab.
- `backend/README.md` und ADR-054 beschrieben das alte Verhalten und sind angepasst.

**Folge für Sascha:** Jede neue Verbindung hat zunächst alle Rechte des Kontos, beim Betreiber auch die Moderation. Einschränken geht erst danach unter „Verbundene Apps“.
