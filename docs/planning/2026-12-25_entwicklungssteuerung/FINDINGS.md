# Befunde

Format: `- [ ] → Phase N: <Erkenntnis>`. Erledigte Einträge abhaken.

- [ ] → Phase 2: Beschriftungen für neue Rechte stehen an zwei Stellen: `Consent::choose` (`match` ohne Vorgabe, ein fehlendes Recht bricht die Zustimmungsseite ab) und `frontend/src/app/features/account/account.ts`.
- [ ] → Phase 2: `Consent::offered` ist die Stelle, an der ein Konto ohne wirksames Recht abgewiesen wird (heute 403); dorthin gehört „Dieses Konto darf nur spielen.“
- [ ] → Phase 6: Die Zustimmung erteilt immer alle Rechte des Kontos. Anleitungen dürfen nicht empfehlen, beim Verbinden weniger Rechte zu wählen; ausschalten geht erst danach unter „Verbundene Apps“ ([ADR-042](../../decisions/042-verbindungen-bleiben-bestehen.md)).
- [ ] → Phase 8: Ungeprüft gegen den Server sind gleichzeitige Erneuerung auf MariaDB, erneutes Verbinden in ChatGPT ohne Löschen des Connectors, der Worker und `tools/m2/probes/`. Beim Worker danach alle Rechte außer `content:read`, `assets:write` und `jobs:work` ausschalten.
