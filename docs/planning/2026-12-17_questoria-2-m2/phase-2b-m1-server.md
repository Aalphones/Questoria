# Phase 2b – Schlussprobe M1 auf questoria.info

## Kontext

[Kontrakt](README.md) · [M1-Plan](../../archive/2026-12/2026-12-16_questoria-2-m1/README.md) und dessen [Phase 10](../../archive/2026-12/2026-12-16_questoria-2-m1/phase-10-abnahme.md) (Muster der Nachweise, Liste der offenen Belege) · Report-Backs der Phasen 3, 1, 2 und 2a · `backend/src/Controllers/SetupController.php` (Accounts A, B, C über `POST /api/setup/user`) · `backend/src/Authoring/Access.php`, `backend/src/Controllers/SavegameController.php` · Probe-Skripte unter `tools/m2/probes/`.

Gesammelte Probe (README → Betrieb): Diese Phase arbeitet in einem Lauf auch die offenen Probe-Zeilen von [Phase 2](phase-2-release.md) und Station 3 von [Phase 2a](phase-2a-chatgpt.md) ab und schreibt deren Report-Backs. Code-Fixes werden gesammelt, committet und mit einem Deploy-Befehl an Sascha übergeben; danach werden nur die betroffenen Punkte wiederholt.

M1 war lokal abgenommen, aber nie auf dem Server. Diese Phase belegt das M1-Ziel „private Welt per MCP erstellen und spielen“ auf questoria.info und schließt die M1-Belege, die ohne Beitragsrolle prüfbar sind. Die Contributor-Rolle bleibt in Phase 14, weil es sie erst ab Phase 9 gibt.

## Akzeptanzkriterien

- Auf questoria.info existieren A, B und C mit je einem Spielerprofil. A besitzt die Welt aus Phase 2 (Claude Code) und die aus Phase 2a (ChatGPT).
- B und C sehen keine der Welten von A im Katalog, Manifest und Medium antworten mit 404 bzw. 403 ohne Sitzung. Geratene Welt-, Entwurfs- und Release-IDs ergeben dasselbe `not_found` wie fremde. Ein Aufruf mit `owner_id` ergibt `INVALID_ARGUMENT`.
- Ein Listen-Cursor von A, den B verwendet, wird abgelehnt. Ein Cursor aus einer anderen Liste desselben Kontos wird abgelehnt.
- Spielstände von A sind für B weder lesbar noch schreibbar (fremde Profil-ID im Pfad oder Körper ergibt 404 bzw. 403, nichts ändert sich in der Datenbank).
- Zwei parallele Spielstand-Schreibvorgänge mit derselben Revision ergeben einmal 200 und einmal 409.
- STATE.md und der M1-Plan nennen M1 als auf questoria.info abgeschlossen, mit Datum.

## Umsetzung

- [ ] Offene Probe-Zeilen aus `phase-2-release.md` gegen questoria.info abarbeiten, danach `deploy.cmd backup` und `restore-probe.ps1` mit der echten Welt (Report-Back Phase 3). Report-Back in `phase-2-release.md`.
- [ ] Station 3 aus `phase-2a-chatgpt.md` abarbeiten (ChatGPT-Welt belegen und spielen). Report-Back in `phase-2a-chatgpt.md`.
- [ ] Accounts B und C über `POST /api/setup/user` anlegen, falls Phase 2 sie nicht schon angelegt hat; Zugangsdaten nur in `deploy.env` bzw. lokal, nie im Repository.
- [ ] Probe-Skript `tools/m2/probes/m1-access.mjs` (JS-MCP-SDK und `fetch`, Muster wie die Skripte aus Phase 1 und 2) mit Ausgabe je Punkt `[n/m] <Punkt>: ok|FEHLER <Befund>` für jedes Akzeptanzkriterium oben. Tokens für A, B, C über die OAuth-Anmeldung wie in Phase 1.
- [ ] Probe gegen questoria.info ausführen, Ergebnis mit Datum, Client-Versionen und anonymisierten IDs ins Report-Back.
- [ ] `phase-14-abnahme.md` prüfen: die hier belegten M1-Punkte stehen dort nicht mehr.
- [ ] M1-Plan im Archiv: unter dem Report-Back von Phase 10 einen Absatz „Abschluss auf questoria.info“ mit Datum und Verweis auf diese Phase. `STATE.md` entsprechend.
- [ ] Phasenstand in README und `STATE.md`.

## Report-Back
