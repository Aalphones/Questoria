# ADR-027 — Die Autorenebene ist ein PHP-MCP-Endpunkt mit OAuth im Questoria-Backend auf Strato

**Datum:** 15.12.2026 · **Status:** angenommen

**Vorgänger:** ändert Critical Rule 1 in `AGENTS.md` (bisher: Content nie über einen Endpoint schreibbar). Ergänzt [ADR-002](002-php-stack-und-betrieb.md) (Betrieb auf Shared Hosting ohne Kommandozeile) und [ADR-003](003-backend-ausserhalb-des-webbereichs.md) (Ablage außerhalb des ausgelieferten Bereichs). Weicht vom Masterplan § 5.6 ab, der einen separaten Node-Dienst vorschlägt und PHP-MCP auf Shared Hosting ausdrücklich als Alternative zulässt.

## Kontext

Ab M1 sollen Agenten Welten über MCP anlegen und ändern. Dafür braucht es einen Schreibweg, Anmeldung und Rechte. Questoria läuft auf Strato Shared Hosting: PHP pro Anfrage, MySQL, keine Kommandozeile, keine dauerhaften Prozesse, keine Grafikkarte. Im Schwesterprojekt Garage existiert bereits ein MCP-Kern mit OAuth in PHP (`C:\Users\sasch\develop\Garage\app\src\Mcp\`, `...\OAuth\`, `...\Auth\McpAuth.php`, `...\Auth\Scopes.php`), der dort mit Claude-Clients läuft.

## Betrachtete Optionen

1. **Separater Node-Dienst als Authoring Gateway (Masterplan-Vorschlag).** Offizielles MCP-SDK, eigener Speicher. Braucht einen zweiten Host mit Betrieb und Kosten und eine zweite Wahrheit für Accounts und Rechte, die mit MySQL synchron gehalten werden müsste. Verworfen.
2. **Lokaler stdio-MCP für Claude Code und Codex, Remote-MCP später.** Zwei Transporte im Kern, doppelter Code; Chat-Clients ohne lokale Prozesse (claude.ai, ChatGPT) blieben bis M2 außen vor. Verworfen.
3. **MCP-Endpunkt im vorhandenen PHP-Backend, Kern aus Garage übernommen, Transport Streamable HTTP, Anmeldung über OAuth.** Gewählt.

## Entscheidung

**Ort und Transport.** Der MCP-Endpunkt ist Teil des Questoria-Backends und läuft auf Strato neben der Spieler-API. Transport ist ausschließlich Streamable HTTP über HTTPS; es gibt keinen stdio-Transport. Der lokale Fall (Claude Code, Codex) spricht HTTP gegen das lokale PHP-Backend. Der MCP-Kern und der OAuth-Server werden aus Garage übernommen und an Questorias Accounts angepasst, nicht neu geschrieben.

**Anmeldung und Scopes.** Agenten melden sich per OAuth im Namen eines Accounts an. Das Sitzungs-Cookie der Spieler (`qst_session`, ADR-008) öffnet den MCP-Endpunkt nie, ein MCP-Token öffnet die Spieler-API nie. Scopes nach Masterplan § 5.6: `content:read`, `draft:write`, `assets:write`, `preview:read`, `release:submit`, `release:publish`, `release:rollback`, `world:share`, `world:share:revoke`, `community:publish`, `contribution:create`, `contribution:submit`, `contribution:review`, `contribution:merge`, `world:report`. Scopes begrenzen, was ein Token überhaupt darf; ob es ein bestimmtes Objekt darf, entscheidet zusätzlich der Besitz ([ADR-028](028-besitz-rechte-und-beitraege.md)). **M0 vergibt nur `content:read`** und baut keinen produktiven Schreibzugriff.

**Ablage.** Entwürfe und hochgeladene Dateien liegen außerhalb des ausgelieferten Bereichs, neben `backend/` (ADR-003), getrennt vom freigegebenen Content. Freigegebene Releases regelt [ADR-030](030-release-schnitt.md).

**Erzeugung über eine Auftrags-Queue (gebaut in M2, Masterplan § 5.5 `request_asset_generation`).** Strato erzeugt selbst nichts. Ein Agent ohne eigene Erzeugungswerkzeuge (claude.ai, ChatGPT) stellt per MCP einen Auftrag ein: Art `image`, `speech` oder `music`, Prompt, Stilsatz bzw. Stimme, Ziel-Rolle und Welt. Der Auftrag liegt in MySQL. Ein Desktop-Agent desselben Accounts holt Aufträge ab — die Verbindung geht immer vom Desktop aus, Strato erreicht den Rechner nie, kein ComfyUI-Port ist von außen offen —, erzeugt lokal auf der Grafikkarte und liefert die Datei über `prepare_asset_upload`/`finalize_asset_upload` zurück. Ist der Rechner aus, bleiben Aufträge `pending`; eine abgebrochene Abholung wird nach Ablauf wieder freigegeben. Fertige Bild- und Tondateien dürfen auch ohne Auftrag direkt hochgeladen werden. Bild-, Szenen- und Bake-Worker laufen ab M2 lokal bei Sascha, nie auf Strato.

## Konsequenzen

- **Critical Rule 1 ändert sich:** Die Spieler-API bleibt für Content read-only. Die Autorenebene ist ein ausdrücklich getrennter, kontrollierter Schreibweg mit eigener Anmeldung.
- Accounts, Rechte, Entwürfe, Aufträge und Releases haben genau eine Wahrheit: die MySQL-Datenbank des Backends.
- PHP-Laufzeitgrenzen gelten auch für MCP: Upload-Größen, Request-Zeitlimits, kein Hintergrundprozess. Phase 6 von M0 misst Upload-Grenzen, Staging außerhalb des Webroots, den atomaren Release-Zeiger und geschützten Abruf auf Strato oder benennt die Fernprobe als offen.
- Es gibt kein offizielles MCP-SDK für PHP in diesem Projekt; der Protokollstand des übernommenen Kerns muss gegen die Clients geprüft werden (Phase 6: `get_capabilities` nach OAuth-Anmeldung aus Claude Code).
- **Musik (entschieden 17.12.2026, [ADR-033](033-desktop-worker-und-scene-compiler.md)):** kein Auftragstyp in M2, Musik kommt als lizenzfreie Datei per Upload. Wer Aufträge abholt, regelt ebenfalls ADR-033.
- **Rückweg:** Trägt Strato die Last oder die Laufzeitgrenzen nicht, zieht der MCP-Kern auf einen eigenen Host um und greift weiter auf dieselbe MySQL-Datenbank zu; Tool-Verträge und Scopes bleiben gleich, nur der Endpunkt wechselt.

## Messergebnis M0 · 16.12.2026

Claude Code 2.1.346 und Codex 0.177.4 riefen lokal nach OAuth `get_capabilities` und beide Werkzeuge zur Bildübertragung auf. Pro Client kam dasselbe 89-Byte-PNG inline und per PUT mit der SHA-256-Prüfsumme der Quelle an. Den binären PUT führte jeweils ein lokales Hilfsskript aus. Lokal wies die Probe 262.145 Byte inline und 5.242.881 Byte per PUT zurück. Diese Prüfungen betreffen die Anwendungsgrenzen von 256 KiB bzw. 5 MiB. [Client- und HTTP-Protokoll](../planning/2026-12-14_questoria-2-m0/phase-6-mcp-strato.md#report-back)

**Strato-Messwerte offen.** Für Uploadgröße, PHP-Laufzeit, Staging außerhalb des Webroots, atomaren Release-Zeiger mit Rückweg und geschützten Abruf fehlt ein freigegebener isolierter Zielordner mit eigener Datenbank. Die lokalen Grenzwerte belegen die Grenzen des Hostings nicht. Die Ergebnisse für OAuth, `get_capabilities` und Bildübertragung aus claude.ai und ChatGPT sind bis zur Fernprobe offen. [Prüfpunkte](../planning/2026-12-14_questoria-2-m0/REPORT.md#mcp-und-strato)
