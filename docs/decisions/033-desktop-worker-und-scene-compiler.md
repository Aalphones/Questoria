# ADR-033 — Aufträge erledigt ein lokaler Node-Worker oder eine Claude-Code-Sitzung, der Scene Compiler läuft im Worker

**Datum:** 17.12.2026 · **Status:** angenommen

**Vorgänger:** konkretisiert die Auftrags-Queue aus [ADR-027](027-autorenebene-php-mcp-auf-strato.md) und schließt dessen offenen Punkt zur Musik. Ergänzt [ADR-032](032-renderer-licht-und-25d.md). Quelle: Masterplan §§ 5.5, 7.4, [M2-Plan](../archive/2026-12/2026-12-17_questoria-2-m2/README.md).

## Kontext

Online-Agenten (claude.ai, ChatGPT) haben keine lokalen Erzeugungswerkzeuge. Strato erzeugt selbst nichts und erreicht den Rechner des Betreibers nie. Bilder entstehen lokal in ComfyUI, Sprache mit Orpheus oder Kokoro, Gebäude-GLBs aus einem Generator. Offen war, wer die Aufträge auf dem Rechner abholt, und ob Musik ein Auftragstyp wird.

## Betrachtete Optionen

1. **Nur eine Claude-Code-Sitzung mit den vorhandenen Skills.** Wenig neuer Code, aber nur aktiv, wenn jemand eine Sitzung startet, und jeder Auftrag kostet Modell-Tokens.
2. **Nur ein festes Worker-Programm.** Läuft unbeaufsichtigt, kann aber bei ungewöhnlichen Aufträgen nicht nachschärfen.
3. **Beide über denselben Vertrag:** ein Node-Worker für die Standardfälle, eine Claude-Code-Sitzung für Aufträge, die mehr Urteil brauchen. Gewählt.

## Entscheidung

**Ein Vertrag, zwei Abholer.** Aufträge liegen in MySQL (`jobs`). Abgeholt, abgeliefert und als gescheitert gemeldet wird ausschließlich über MCP (`claim_job`, `complete_job`, `fail_job`, Scope `jobs:work`, nur Aufträge desselben Accounts), Dateien über `prepare_asset_upload`/`finalize_asset_upload`. Der Node-Worker unter `tools/worker/` und eine Claude-Code-Sitzung mit den Skills `krea2-bilder`, `flux2-bilder` und `vertonung` sind gleichwertige Abholer. Eine Leihfrist von 15 Minuten gibt abgebrochene Aufträge wieder frei, nach drei Versuchen ist ein Auftrag gescheitert.

**Auftragstypen in M2:** `image`, `speech`, `scene_compile`. **Musik ist kein Auftragstyp.** Musik kommt als fertige Datei aus einer lizenzfreien Quelle per Upload, mit Lizenz und Herkunft.

**Scene Compiler im Worker.** Generatoren sind reine, deterministische Node-Funktionen mit `@gltf-transform/core` im Worker. PHP prüft Parameter und Budget, bevor ein Auftrag entsteht, und hält den Cache über einen Eingabe-Hash. Blender und Lightmap-Bake sind in M2 nicht Teil des Compilers.

## Konsequenzen

- Der Rechner des Betreibers ist der einzige Erzeuger. Ist er aus, warten Aufträge im Zustand `pending`.
- Ein Token mit `jobs:work` darf Assets in fremden Entwürfen desselben Accounts ablegen. Der Scope ist deshalb auf der Zustimmungsseite nicht vorausgewählt.
- Neue Generatoren und neue Auftragstypen sind Plattformcode mit Review, nie MCP-Eingaben.
- **Rückweg:** Fällt der Node-Worker weg, bleibt die Claude-Code-Sitzung als Abholer, ohne Änderung am Server. Zieht der Compiler später auf einen eigenen Host, ändert sich nur, wer `claim_job` aufruft.
