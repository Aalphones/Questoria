# Entwicklungssteuerung: Rollen, Aufträge und Verwaltung per MCP

Stand 25.12.2026, Richtung von Sascha freigegeben. Start nach dem [Spielausbau](../2026-12-24_spielausbau/README.md), vor dem [Nachtatelier, Kapitel 1](../../../planning/2026-12-22_nachtatelier-kapitel-1/README.md). Grundlage ist das eingereichte [MCP-First-Konzept](../../../planning/2026-12-25_mcp-first-konzept.md). Die Entscheidungen stehen in [ADR-054](../../../decisions/054-drei-rollen-und-alles-per-mcp.md) und [ADR-055](../../../decisions/055-eine-auftragswarteschlange.md).

Ziel: Questoria lässt sich aus jedem verbundenen Chat weiterentwickeln und verwalten. Eine Idee wird am Telefon als Vorschlag eingereicht und freigegeben, ein Agent am Rechner holt den Auftrag ab, plant, liefert das Ergebnis, und die Abnahme geht wieder vom Telefon aus. Alles, was im Browser geht, geht auch im Chat. Wer was darf, hängt an drei Rollen.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Verbindungen bleiben bestehen](phase-1-verbindung.md) | heikel | complete |
| 2 | [Drei Rollen und wirksame Rechte](phase-2-rollen.md) | heikel | complete |
| 3 | [Warteschlange für Entwicklungsaufträge](phase-3-warteschlange.md) | heikel | complete |
| 4 | [Vorschläge, Pläne und Freigaben per MCP](phase-4-vorschlaege.md) | heikel | complete |
| 5 | [Verwaltung per MCP](phase-5-verwaltung.md) | standard | complete |
| 6 | [Der Server erklärt sich selbst](phase-6-agentenleitfaden.md) | standard | complete |
| 7 | [Auftragszentrale im Browser](phase-7-auftragszentrale.md) | standard | complete |
| 8 | [Auslieferung und erster echter Durchlauf](phase-8-betrieb.md) | standard | complete, offene Abnahmen unten |

Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md), [AGENTS.md](../../../../AGENTS.md) und die dort genannten Konventionen. A steht für `frontend/src/app/`, B für `backend/src/`, T für `data/_authoring/`. Die Phasen laufen nacheinander. Bis Phase 8 wird nichts ausgeliefert.

## Von Sascha entschieden (25.12.2026)

- Questoria bleibt eine Spiele- und Creator-Plattform. Lernen wird eine eigene Ausbaulinie, kein neuer Zweck der Plattform.
- Drei Rollen: Betreiber, Autor, Spieler. Eine Elternrolle erst, wenn jemand außer Sascha ein Kind betreut.
- Alles, was im Browser geht, geht auch per MCP, einschließlich Freigaben.
- Umsetzung nach dem Spielausbau, in der laufenden Umsetzung eingereiht.

## Kontrakt

### Rollen

| Rolle | Herkunft | Darf |
|---|---|---|
| Betreiber | Kontonummer in `OPERATOR_USER_IDS` | alles; über Browser und MCP weder sperrbar noch löschbar noch in der Rolle änderbar |
| Autor | `users.role = 'autor'` | eigene Welten, Konzepte, Vorschläge; eigene Vorschläge und deren Aufträge lesen |
| Spieler | `users.role = 'spieler'` | spielen und das eigene Profil ändern; keine MCP-Verbindung, keine Konzepte, keine Leitfäden |

Wirksames Recht = Obergrenze der Rolle, ohne die für das Konto abgeschalteten Rechte, geschnitten mit den beim Verbinden erteilten, ohne die je Verbindung abgeschalteten. Die Berechnung steht an genau einer Stelle, `Scopes::allowed`.

Neue Rechte: `development:read` und `development:propose` (Autor, Betreiber); `development:work`, `development:approve`, `users:manage`, `guide:manage` (nur Betreiber). `moderation:decide` bleibt beim Betreiber, alle übrigen vorhandenen Rechte bekommt auch der Autor.

### Auftragsarten und Zustände

Eine Tabelle `jobs`, zwei Gruppen von Arten. Medienaufträge `image`, `speech`, `scene_compile` verhalten sich unverändert. Entwicklungsaufträge `plan`, `implement`, `content`, `asset` (Handarbeit, etwa Blender) laufen so:

| Zustand | Anzeige | Weiter zu |
|---|---|---|
| `draft` | Wartet auf Freigabe | `pending` (Plan freigeben), `cancelled` |
| `pending` | Offen | `claimed` (übernehmen), `blocked`, `cancelled` |
| `claimed` | In Arbeit | `review` (Ergebnis melden), `pending` (zurücklegen, Fehler mit neuem Versuch, Leihe abgelaufen), `failed`, `blocked`, `cancelled` |
| `review` | Wartet auf Abnahme | `ready` (abnehmen), `pending` (zurückgeben mit Notiz, Versuche zählen neu), `cancelled` |
| `ready` | Fertig | – |
| `blocked` | Blockiert | `pending`, `cancelled` |
| `failed` | Gescheitert | `pending` (neu öffnen), `cancelled` |
| `cancelled` | Abgebrochen | – |

Übernehmen kann nur, wer `development:work` hat, und nur Aufträge, deren Vorgänger alle `ready` sind. Die Leihe gilt 2 Stunden und wird mit `heartbeat_job` verlängert. Nach drei Versuchen ohne Ergebnis steht der Auftrag auf `failed`. Wird ein Vorgänger abgebrochen, gehen `pending`-Aufträge, die auf ihn warten, auf `blocked`. Fortsetzen löst die Abhängigkeit.

### Vorschläge

Ein Vorschlag ist ein Spielkonzept mit Zustand: `submitted`, `accepted`, `rejected`, gespeichert in `development_proposals`. „Erledigt“ ist kein eigener Zustand, sondern abgeleitet: angenommen, mindestens ein Auftrag, alle nicht abgebrochenen fertig. Gescheiterte Medienaufträge zählen dabei nicht, sie lassen sich nicht neu öffnen. Annehmen legt einen Auftrag `plan` an. Aufträge, auch für Medien, bekommt nur ein angenommener Vorschlag.

### Werkzeuge

| Werkzeug | Recht | Phase |
|---|---|---|
| `heartbeat_job`, `review_job`; `claim_job`, `complete_job`, `fail_job`, `list_jobs`, `get_job_status` erweitert | `development:work`, `development:approve`, `development:read` | 3 |
| `submit_proposal`, `list_proposals`, `review_proposal`, `submit_job`, `submit_plan` | `development:propose`, `development:read`, `development:approve`, `development:approve`, `development:work` | 4 |
| `list_users`, `get_user`, `create_user`, `update_user`, `delete_user`, `list_audit_events` | `users:manage` | 5 |
| `list_connections`, `set_connection_permission`, `disconnect_connection` | `content:read`, für fremde Konten `users:manage` | 5 |
| `save_guide`, `archive_guide`, `decide_guide_proposal` | `guide:manage` | 5 |
| `delete_concept`, `delete_concept_file` | `concept:write` | 5 |
| `update_profile` (eigener Anzeigename und Profilbildwahl) | `content:read` | 5 |
| `get_agent_guide` | `content:read` | 6 |

## Finale Abnahmekriterien

Belegt werden alle in Phase 8 auf questoria.info.

- [ ] Vom Telefon aus: Konzept schreiben, als Vorschlag einreichen und annehmen. Am Rechner: Planauftrag übernehmen, Plan mit zwei abhängigen Aufträgen einreichen. Vom Telefon: Plan freigeben. Am Rechner: ersten Auftrag liefern. Vom Telefon: abnehmen. Erst danach ist der zweite übernehmbar. **Zur Hälfte belegt:** Konzept, Einreichen und Annehmen über ChatGPT, der Planauftrag steht offen. Ab dem Übernehmen ungeprüft auf dem Server.
- [ ] Eine Verbindung funktioniert einen Tag später noch, ohne neu verbunden zu werden. **Offen:** frühestens am 27.12.2026 prüfbar.
- [x] Ein Konto mit Rolle Spieler bekommt keine MCP-Verbindung und sieht weder Konzepte noch Leitfäden noch Entwicklung. **Beleg:** Anmeldung des Probekontos als Spieler abgewiesen, Konzepte, Leitfäden und Entwicklung antworten mit 403.
- [x] Ein Autor sieht nur eigene Vorschläge und kann nichts freigeben, was nicht seine eigene Welt ist. **Beleg:** Probekonto sah nur den eigenen Vorschlag, weder fremdes Konzept noch fremden Auftrag; Annehmen und Freigeben der Welt „Laternenhof“ abgewiesen.
- [x] Ein abgeschaltetes Kontorecht wirkt sofort auf bestehende Verbindungen. **Beleg:** dieselbe Verbindung konnte direkt danach kein Konzept mehr speichern.
- [x] Nutzer anlegen, Rolle ändern, Verbindung trennen und Leitfaden ändern gehen im Chat. **Beleg:** Konto angelegt und gelöscht, zwei Rollen geändert, eine Verbindung getrennt (Token und Erneuerung danach abgewiesen), Leitfaden `ablauf` Fassung 4.
- [x] Der Worker erledigt einen Bildauftrag wie vorher. **Beleg:** Auftrag `a07f74a4…` fertig, mit der Verbindung von vor der Auslieferung.
- [ ] Die Auftragszentrale zeigt denselben Stand wie der Chat und bietet nur erlaubte Übergänge an. **Offen:** auf dem Server nicht angesehen.

## Von mir gesetzt

| Entscheidung | Grund |
|---|---|
| Betreiber bleibt an `OPERATOR_USER_IDS` und ist per MCP nicht vergebbar | Sonst könnte ein einziger eingeschleuster Text den Betreiber wechseln |
| Bestehende Konten werden Autor, neue Konten Spieler | Niemand verliert etwas, neue Konten starten ohne Bau-Rechte |
| Passwörter laufen nie über MCP; ein per Chat angelegtes Konto bekommt sein Passwort im Browser | Passwörter gehören nicht in einen Chatverlauf |
| Eine Verbindung kann sich selbst keine abgeschalteten Rechte zurückgeben | Sonst wäre das Abschalten je Verbindung wirkungslos |
| Endgültiges Löschen verlangt ein Bestätigungsfeld mit dem Namen | Schutz vor Versehen |
| Ein Vorschlag ist ein Spielkonzept mit Zustand, keine zweite Dokumentart | Versionen, Dateien und Besitz gibt es dort schon |
| Aufträge liegen in der vorhandenen Tabelle, `claim_job` und `complete_job` werden erweitert | Das Konzept verlangt eine Warteschlange; der Worker bleibt unverändert |
| Der technische Phasenplan bleibt als Datei unter `docs/planning/`, der Auftrag nennt Pfad und Commit in `plan_ref` | Kein zweiter Aufgabenbestand mit gleichem Inhalt |
| Entwicklungsaufträge übernimmt und plant nur der Betreiber | Sie ändern das Programm |
| Autoren reichen Vorschläge ein, `submit_job` ist dem Betreiber vorbehalten | Eine Warteschlange, die der Betreiber füllt |
| Leihe 2 Stunden, drei Versuche | Entwicklungsarbeit dauert länger als ein Bildauftrag mit 15 Minuten |
| Auf der Tafel sind Knöpfe der Hauptweg, Ziehen gibt es zusätzlich am Rechner | Ziehen mit dem Browser-Standard geht auf dem Telefon nicht |
| Die verlängerte Verbindung wird aus den [persönlichen Aufgaben](../../../planning/2026-12-22_persoenliche-aufgaben/README.md) vorgezogen | Ohne sie verliert ChatGPT nach einer Stunde den Zugriff |

## Unsicher

- Worker und Entwicklung teilen sich `claim_job` und `complete_job`. Prüfung: in Phase 8 läuft ein Bildauftrag über den unveränderten Worker.
- Ob ChatGPT nach Phase 1 neue Rechte durch bloßes Neuverbinden bekommt, ist nur aus dem Code abgeleitet. Prüfung: in Phase 8 den bestehenden Connector neu verbinden und `get_identity` lesen.

## Offen

- Das [RC-Rennspiel-Konzept](../../../planning/2026-12-25_rc-rennspiel-konzept.md) wird nach Phase 8 als erster echter Vorschlag eingereicht. Der Bauzeitpunkt fällt bei der Freigabe des Plans; bis dahin steht es als M7 in der Roadmap.

## Summary

Abgeschlossen am 26.12.2026 und auf questoria.info ausgeliefert: drei Rollen, dauerhafte Verbindungen, eine Warteschlange für Entwicklungsaufträge, Vorschläge und Freigaben per MCP, Verwaltung im Chat, Anleitung je Rolle und die Auftragszentrale im Browser. Fünf der acht finalen Kriterien sind auf dem Server belegt, drei sind offen. Rückweg und Stand der Auslieferung stehen im Report-Back der [Phase 8](phase-8-betrieb.md).

## Files touched

`backend/` (OAuth, MCP-Werkzeuge, Aufträge, Nutzerverwaltung, Migrationen 044–047), `frontend/src/app/` (Nutzer, Verbundene Apps, Auftragszentrale), `tools/worker/`, `data/_authoring/CLIENTS.md`, `docs/`.

## Commits

`97b6927` bis `fef8746` auf `master` (Phasen 1–7), danach die Abschlusscommits der Phase 8.

## Deviations from plan

- Die Proben mit dem Probekonto liefen vom Rechner aus. Sascha hat nur Konzept, Vorschlag und Annahme über ChatGPT ausgeführt, das Gerät ist nicht festgehalten.
- Claude Code nutzt die Verbindung von claude.ai, die lokalen Einträge in Claude Code und Codex sind entfernt.
- Das RC-Rennspiel-Konzept ist nicht eingereicht.

## Follow-ups

- Durchlauf zu Ende gehen: Der Planauftrag zu „Probe Durchlauf“ steht offen. Plan mit zwei abhängigen Probeaufträgen einreichen, freigeben, ersten liefern, abnehmen; dabei einen Vorgänger abbrechen und den angehaltenen Auftrag fortsetzen. Danach Probekonzept entfernen.
- Am 27.12.2026 oder später prüfen, dass die Verbindungen noch stehen.
- Auftragszentrale `/development` am Telefon hoch und quer ansehen, am Rechner eine Karte ziehen.
- [RC-Rennspiel-Konzept](../../../planning/2026-12-25_rc-rennspiel-konzept.md) als ersten echten Vorschlag einreichen.
- Desktop-Worker neu anmelden (`tools/worker/.tokens.json` löschen) und seine Rechte auf `content:read`, `assets:write`, `jobs:work` beschränken.
- ChatGPT: Anweisung und `get_agent_guide` sowie Neuverbinden ohne Löschen ungeprüft. `tools/m2/probes/` liefen nicht gegen den Server.
- Probekonto „test“ sperren; es besitzt eine Welt und lässt sich deshalb nicht löschen.
