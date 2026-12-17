# Findings

Format: `- [ ] → Phase N: <Erkenntnis>` — eine Zeile je Erkenntnis, die eine spätere Phase betrifft. Abgehakt, wenn die Zielphase sie eingearbeitet hat.

- [x] → Phase 4: Ohne Medien ist auf dem Server keine Welt einreichbar (jedes Bild-Pflichtfeld meldet `invalid_asset`, beide Prüfstufen). Phase 4 ist damit Voraussetzung für den Rest der M1-Probe in Phase 14; die M1-Platzhalter (`Assets::fixtures`) gibt es nur lokal per Kommandozeile.
- [ ] → Phase 13: ChatGPT fordert beim erneuten Anmelden die Rechteliste vom ersten Verbinden an und kein `offline_access` (17.12.2026). Neue Rechte erst nach Neuanlage des Connectors. Prüfen, ob `offline_access` in `scopes_supported` der Ressourcen-Discovery (`Discovery::protectedResource`) ChatGPT zum Anfordern bringt; außerdem ist `offline_access` auf der Zustimmungsseite nicht vorausgewählt.
- [ ] → Phase 14: `tools/m2/probes/m1-access.mjs` prüft die parallelen Spielstände (200/409) noch nicht; mit der ersten veröffentlichten Welt ergänzen. `login.mjs` holt Tokens für A (Browser) sowie B und C (Zugang in `deploy.env`).
- [ ] → Phase 14: Vorgaben aus Phase 4 mit echten Einmaladressen bei 5, 10 und 20 MiB messen, PHP-/GD-Grenzen erheben und die ausgelieferten Limits bei Bedarf senken. Für Importproben vor dem Deploy einen kontrollierten Host in `ASSET_IMPORT_HOSTS` eintragen. Verbindung mit `assets:write` neu autorisieren.
- [ ] → Phase 14: Worker mit eigener OAuth-Verbindung und allen vier Rechten anmelden. Bild und Sprache bis zum fertigen Asset, Claude Code als zweiten Abholer, abgelaufene Leihen, Konten- und Entwurfsgrenzen sowie Quote prüfen. Für `STYLE_REQUIRED` einen reservierten Entwurf vor `create_world` verwenden, da das Weltschema den Stilsatz bereits verlangt.
