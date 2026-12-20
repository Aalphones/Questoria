# Phase 2b – Schlussprobe M1 auf questoria.info

## Kontext

[Kontrakt](README.md) · [M1-Plan](../2026-12-16_questoria-2-m1/README.md) und dessen [Phase 10](../2026-12-16_questoria-2-m1/phase-10-abnahme.md) (Muster der Nachweise, Liste der offenen Belege) · Report-Backs der Phasen 3, 1, 2 und 2a · `backend/src/Controllers/SetupController.php` (Accounts A, B, C über `POST /api/setup/user`) · `backend/src/Authoring/Access.php`, `backend/src/Controllers/SavegameController.php` · Probe-Skripte unter `tools/m2/probes/`.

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

- [x] Offene Probe-Zeilen aus `phase-2-release.md` gegen questoria.info abarbeiten, danach `deploy.cmd backup` und `restore-probe.ps1` mit der echten Welt (Report-Back Phase 3). Report-Back in `phase-2-release.md`. — Blockiert bis Phase 4 (keine Medien auf dem Server), nach Phase 14 verschoben. — 20.12.2026 in Phase 14 erledigt, Report-Back in `phase-2-release.md`.
- [ ] Station 3 aus `phase-2a-chatgpt.md` abarbeiten (ChatGPT-Welt belegen und spielen). Report-Back in `phase-2a-chatgpt.md`. — Verbindung belegt, Veröffentlichen blockiert bis Phase 4, Rest nach Phase 14 verschoben. — Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
- [x] Accounts B und C über `POST /api/setup/user` anlegen, falls Phase 2 sie nicht schon angelegt hat; Zugangsdaten nur in `deploy.env` bzw. lokal, nie im Repository.
- [x] Probe-Skript `tools/m2/probes/m1-access.mjs` (JS-MCP-SDK und `fetch`, Muster wie die Skripte aus Phase 1 und 2) mit Ausgabe je Punkt `[n/m] <Punkt>: ok|FEHLER <Befund>` für jedes Akzeptanzkriterium oben. Tokens für A, B, C über die OAuth-Anmeldung wie in Phase 1.
- [x] Probe gegen questoria.info ausführen, Ergebnis mit Datum, Client-Versionen und anonymisierten IDs ins Report-Back.
- [x] `phase-14-abnahme.md` prüfen: die hier belegten M1-Punkte stehen dort nicht mehr.
- [x] M1-Plan im Archiv: unter dem Report-Back von Phase 10 einen Absatz „Abschluss auf questoria.info“ mit Datum und Verweis auf diese Phase. `STATE.md` entsprechend. — Stattdessen Absatz „Stand auf questoria.info“; der Abschluss folgt mit Phase 14. — 20.12.2026: Absatz „Abschluss auf questoria.info“ ergänzt.
- [x] Phasenstand in README und `STATE.md`.

## Report-Back

**17.12.2026 · Teilprobe auf questoria.info, Rest in Phase 14 (Entscheidung Sascha).** M1 ist auf dem Server nicht abgeschlossen.

**Blocker:** Auf dem Server lässt sich vor Phase 4 keine Welt einreichen. Jedes Bild-Pflichtfeld (Kartenkachel, Etappen-Illustration, Missionshintergrund) braucht ein Medium der Welt, sonst meldet `validate_draft` auf beiden Stufen `invalid_asset`. Medien entstehen bisher nur über die lokale Kommandozeile (`Assets::fixtures`, M1). Belegt an einer Testwelt von B: fünf Blocker `invalid_asset`, einer je Bildfeld. Damit fehlen Release, Galaxie, Spiel und Rückrollen. Entscheidung: kein Ersatzweg vor Phase 4, der Rest läuft in der gesammelten Probe von Phase 14.

**Konten:** B und C über `POST /api/setup/user` angelegt (Benutzer 2 und 3, je ein Spielerprofil). Ihre Zugänge stehen in `deploy.env` unter `PROBE_B_*` und `PROBE_C_*`. Tokens holt `tools/m2/probes/login.mjs` per OAuth mit PKCE und Formular-Anmeldung, für A wartet es auf die Anmeldung im Browser. A war für diese Teilprobe nicht nötig: Die IDs von A (Welt `6b28…`, Entwurf `4f79…`, Profil 2, ChatGPT-Familie `b10a…`) stammen aus dem Datenbankabzug.

**Probe `m1-access.mjs`** (Node 26.4.0, MCP-SDK 1.29.0, zweiter Lauf 17.12.2026 gegen questoria.info): 17 von 18 Punkten ok, einer offen.

- ok: B und C mit Profil. Kataloge von B und C ohne Welt von A. Manifest der Welt von A für B 404, Medium ohne Sitzung 403, mit Sitzung von B 404 (beides noch ohne Release von A, nach Phase 4 mit `--a-release` wiederholen).
- ok: Welt, Entwurf und Release von A ergeben für B dasselbe `not_found` wie zufällige IDs, auch `rollback_release` mit geratener Release-ID. `owner_id` ergibt `INVALID_ARGUMENT` an `/arguments`.
- ok: Cursor sind an Konto und Liste gebunden. Der eigene Cursor liefert Seite 2. Der Cursor von B wird bei C mit `invalid_cursor` abgelehnt, ebenso in einer zweiten Liste von B. Beide Gegenlisten haben 51 Einträge, die Ablehnung ist also nicht trivial. Abweichung vom Wortlaut: geprüft mit dem Cursor von B bei C statt von A bei B, derselbe Code-Pfad ohne Testdaten im Konto von A.
- ok: Fremde Profil-ID im Pfad (Liste, Lesen, Schreiben) und fremde Welt mit eigenem Profil ergeben 404. Spielstände und Profile im Datenbankabzug vor und nach den Aufrufen gleich.
- ok: `DELETE /api/account/apps/{family}` mit der Familie von A und mit einer erfundenen ergibt 404.
- ok: Abgewähltes Recht fehlt im Token. B meldete sich mit angefordertem `preview:read` an, hakte es nicht an, `get_identity` nennt nur `content:read draft:write`.
- offen: Zwei parallele Spielstand-Schreibvorgänge 200/409 brauchen eine veröffentlichte Welt.

**Probe-Reste auf dem Server:** B hat sechs Welten im Status `reserved` (drei Cursorlisten, drei Fehlversuche beim Ermitteln des Welt-Formats), C eine Cursorliste. Sie sind privat, unveröffentlicht und nur für ihr Konto sichtbar.

**In Phase 14 nachzuholen:** offene Zeilen aus Phase 2 (Veröffentlichen, Rückrollen, Aktivierung mit vorhandenem Zielordner, Spiel im Browser, lokale CLI), Station 3 aus Phase 2a (ChatGPT-Connector neu anlegen, einreichen, veröffentlichen, spielen), Punkt 16 dieser Probe und Manifest, Medium mit echtem Release, Sicherung und `restore-probe.ps1` mit echter Welt, Entwurf aus Claude Code (Phase 1), danach der Absatz „Abschluss auf questoria.info“ im M1-Archiv.

**20.12.2026 · Rest in Phase 14.** Parallele Spielstände mit derselben Revision ergeben 200 und 409 (`tools/m2/probes/acceptance.mjs` Punkt 34). B als Mitwirkender bekommt keine Entwurfsrechte an fremden Welten (Punkt 37). Sicherung und Wiederherstellung mit echten Welten: siehe `phase-2-release.md`. Station 3 (ChatGPT) offen, Follow-up laut Entscheidung vom 20.12.2026 („Abschließen ohne Slice“).
