# Befunde

Format: `- [ ] → Phase N: <Erkenntnis>`. Erledigte Einträge abhaken.

- [x] → Phase 2: Beschriftungen für neue Rechte stehen an zwei Stellen: `Consent::choose` (`match` ohne Vorgabe, ein fehlendes Recht bricht die Zustimmungsseite ab) und `frontend/src/app/features/account/account.ts`.
- [x] → Phase 2: `Consent::offered` ist die Stelle, an der ein Konto ohne wirksames Recht abgewiesen wird (heute 403); dorthin gehört „Dieses Konto darf nur spielen.“
- [ ] → Phase 3: Rechteprüfungen gehen über `Scopes::allowed`, die Rolle liefert `Scopes::role`. Ein weiteres Recht braucht `Scopes::ALL`, bei Betreiberrechten `OPERATOR_ONLY`, dazu eine Beschriftung in `Consent::choose` und in `frontend/src/app/models/scopes.ts`. Alle 26 Rechte zusammen haben 408 Zeichen, die Token-Spalten fassen 512.
- [ ] → Phase 5: `CreateUserValidator::role()` und `disabledScopes()` sowie `UserRepository::managedUsers()` sind für `users:manage` wiederverwendbar. Der Schutz der Betreiberkonten steht heute in `UserAdminController` und muss für MCP gemeinsam genutzt werden, nicht kopiert.
- [ ] → Phase 8: Migration 044 macht alle vorhandenen Konten einmalig zu Autoren. Danach Konten, die nur spielen sollen, auf der Seite „Nutzer“ zurückstufen. Auf MariaDB ist sie ungeprüft. Bestehende Verbindungen des Betreibers haben die neuen Rechte erst nach neuem Verbinden.
- [ ] → Phase 6: Die Zustimmung erteilt immer alle Rechte des Kontos. Anleitungen dürfen nicht empfehlen, beim Verbinden weniger Rechte zu wählen; ausschalten geht erst danach unter „Verbundene Apps“ ([ADR-042](../../decisions/042-verbindungen-bleiben-bestehen.md)).
- [ ] → Phase 8: Ungeprüft gegen den Server sind gleichzeitige Erneuerung auf MariaDB, erneutes Verbinden in ChatGPT ohne Löschen des Connectors, der Worker und `tools/m2/probes/`. Beim Worker danach alle Rechte außer `content:read`, `assets:write` und `jobs:work` ausschalten.
