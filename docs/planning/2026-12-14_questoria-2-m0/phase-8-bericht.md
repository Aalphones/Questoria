# 8 · Renderer entscheiden und Bericht

## Kontext

- [README](README.md) mit Gesamtabnahme; Report-Backs der Phasen 1–7; [FINDINGS.md](FINDINGS.md).
- Messdateien `tools/m0/scene/results/*.json` und Screenshots `results/screens/`; Konzeptbild `tools/m0/scene/concept/ziel.webp`.
- ADRs 026–031, `AGENTS.md` (Stack-Tabelle), `docs/code-map.md`, `STATE.md`.
- [Masterplan](../QUESTORIA_2_MASTERPLAN.md) § 3.2 (Renderer-Regeln), § 7.9 (Budgets), § 9 M0 „Abnahme“.
- Fehlerklassen geprüft: keine einschlägig (Auswertung und Doku).

## Abnahme

- `REPORT.md` neben diesem Plan enthält: Geräte (Modell, OS, Browser, Pixeldichte), eine Vergleichstabelle Babylon gegen Three je Gerät und Lichtprofil (Ladezeit kalt/warm, p50/p95/p99, Spitzen über 100 ms, Draw Calls, Dreiecke, Heap-Verlauf über 10 Szenenwechsel), Paketgröße, Spielgefühl-Antworten, Soll-Ist-Vergleich mit dem Konzeptbild (Konzeptbild neben `shot1` beider Renderer), Iso-Befund, MCP- und Strato-Stand je Prüfpunkt. Jeder Wert stammt aus einer benannten Datei; nicht gemessene Werte stehen als „offen“.
- **ADR-032 Renderer, Licht und 2,5D** mit genau einem produktiven 3D-Renderer. Regel aus dem Masterplan: Babylon gewinnt bei ähnlichem Ergebnis; Three nur bei klar besserem Tablet-p95 oder sichtbar besserer Qualität bei gleichem Budget. Dazu: ob der Blender-Bake bleibt (sichtbarer Gewinn im Profil `baked` gegenüber `dynamic` und Aufwand), ob die isometrische 3D-Basis trägt oder ein 2,5D-Profil nötig wird. Ohne echtes Tablet ist die ADR „vorläufig“ und nennt den nachzuholenden Messlauf.
- ADR-027 um die gemessenen Strato-Grenzen (Uploadgröße, Laufzeit) und das Ergebnis der Bildübertragung je Client ergänzt.
- AGENTS.md-Stack-Tabelle um die Zeile „3D-Renderer“ ergänzt; `docs/code-map.md` nennt `tools/m0/scene/` als Wegwerf-Prototyp, der nicht ins Spiel übernommen wird.
- Strato-Probe-Skripte im Testbereich entfernt (vorher Ziel im Chat nennen und Go abwarten) oder als offen benannt.
- STATE.md zeigt M0 als abgeschlossen bzw. die offenen Punkte, und als nächsten Schritt „M1 planen“. M1 wird nicht begonnen.

## Arbeitsschritte

- [x] Messdateien einlesen (kleines Node-Skript `tools/m0/scene/scripts/summarize.mjs`, Ausgabe Markdown-Tabelle) und `REPORT.md` schreiben.
- [x] ADR-032 schreiben, ADR-027 ergänzen.
- [x] AGENTS.md, `docs/code-map.md`, STATE.md nachziehen; README-Tabelle dieses Plans auf „erledigt“ setzen und die Abschnitte Summary bis Follow-ups füllen. Follow-up eintragen: Testwelt für M1 über MCP bauen (Entscheidung 15.12.2026).
- [x] Offene FINDINGS-Einträge entweder abhaken oder als Follow-up übernehmen.
- [x] Plan bis zur Tablet-Abnahme und Strato-Probe im Planungsordner lassen und offene Punkte in STATE.md nennen.
- [x] Commit direkt auf `master`: `docs(m0): Renderer entscheiden und Bericht`.

## Report-Back

**Nachtrag:** Babylon.js ist verbindlich beschlossen. Tablet-Messwerte fehlen weiterhin. Der Start von M1 ist freigegeben.

**16.12.2026 · Phase 8 umgesetzt.** 16 Geräteprotokolle aus Desktop und Smartphone ausgewertet. Babylon ist vorläufig gewählt, der Bake bleibt und die isometrische Ansicht verwendet 3D. Die Tablet-Freigabe, freie Spielmessung und die Strato-Fernprobe bleiben offen. Für die Entfernung der Strato-Probe fehlt ein bestätigtes Ziel mit Go. [Messbericht](REPORT.md) · [ADR-032](../../decisions/032-renderer-licht-und-25d.md)
