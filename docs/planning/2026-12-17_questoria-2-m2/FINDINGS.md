# Findings

Format: `- [ ] → Phase N: <Erkenntnis>` — eine Zeile je Erkenntnis, die eine spätere Phase betrifft. Abgehakt, wenn die Zielphase sie eingearbeitet hat.

- [ ] → Phase 4: Ohne Medien ist auf dem Server keine Welt einreichbar (jedes Bild-Pflichtfeld meldet `invalid_asset`, beide Prüfstufen). Phase 4 ist damit Voraussetzung für den Rest der M1-Probe in Phase 14; die M1-Platzhalter (`Assets::fixtures`) gibt es nur lokal per Kommandozeile.
- [ ] → Phase 13: ChatGPT fordert beim erneuten Anmelden die Rechteliste vom ersten Verbinden an und kein `offline_access` (17.12.2026). Neue Rechte erst nach Neuanlage des Connectors. Prüfen, ob `offline_access` in `scopes_supported` der Ressourcen-Discovery (`Discovery::protectedResource`) ChatGPT zum Anfordern bringt; außerdem ist `offline_access` auf der Zustimmungsseite nicht vorausgewählt.
- [ ] → Phase 14: `tools/m2/probes/m1-access.mjs` prüft die parallelen Spielstände (200/409) noch nicht; mit der ersten veröffentlichten Welt ergänzen. `login.mjs` holt Tokens für A (Browser) sowie B und C (Zugang in `deploy.env`).
