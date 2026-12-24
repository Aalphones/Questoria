# Lexoria – Die Nacht der verlorenen Namen (Einordnung)

**Stand 24.12.2026 · Konzept vorgemerkt, nicht freigegeben, nicht begonnen.**

**Basis:** Entscheidung Sascha vom 24.12.2026: Konzept nur festhalten, **Planung separat nach Abschluss der laufenden Umsetzung**. Die laufende Umsetzung im Verwalter ([Nutzerverwaltung](../../archive/2026-12/2026-12-22_nutzerverwaltung/README.md) M3a, [Spielausbau](../2026-12-24_spielausbau/README.md) M3b, [Nachtatelier, Kapitel 1](../2026-12-22_nachtatelier-kapitel-1/README.md) M3c) bleibt unverändert. Direkt danach sollen [Lexoria](Lexoria.md) und das Schwesterkonzept [Numeria](../2026-12-24_numeria/README.md) soweit möglich **parallel** entstehen — auf gemeinsamer Basis mit [Persönliche Aufgaben per MCP](../2026-12-22_persoenliche-aufgaben/README.md).

Vollständiges Weltkonzept: [Lexoria.md](Lexoria.md). Der dort genannte Querverweis `Numeria.md` zeigt auf das Schwesterkonzept unter [docs/planning/2026-12-24_numeria/README.md](../2026-12-24_numeria/README.md).

## Gemeinsame Basis und Parallelisierung mit Numeria

Beide Konzepte teilen denselben Abschnitt „Vertonung und Bedienung ab dem ersten Schultag“ (Auto-Play nach bewusstem Erststart, 48 × 48 CSS-px Lautsprecher je Text/Option — gegenüber 44 px beim geplanten `read-aloud-button` in [Spielausbau Phase 1/4](../2026-12-24_spielausbau/README.md) —, getrennte Auswahlflächen, Prüflauf Text-ID↔Voice-Asset) sowie dieselbe adaptive MCP-Schnittstelle. Diese Grundlage entsteht einmal gemeinsam; die Weltinhalte und die jeweiligen drei neuen Eventtypen (Lexoria: `sound_hunt`, `word_loom`, `scene_instruction`; Numeria: `split_tray`, `ten_frame_dock`, `mirror_tiles`) lassen sich danach unabhängig und parallel bauen.

## Abgleich mit Bestand und laufenden Plänen

| Baustein aus Lexoria | Stand heute / laufende Pläne | Noch zu planen |
|---|---|---|
| Erste Episode „Echos im Nebel“ (`dialog`, `reveal`, `multiple_choice`, `reward`) | Alle vier Eventtypen existieren bereits (`frontend/src/app/models/content.types.ts`) | Inhalt, Bilder und Sprachclips erstellen |
| Weitere vorhandene Eventtypen (`word_match`, `sorting`, `image_search`, `generate`) | Alle vier existieren bereits | – |
| Musik und Geräusche | [Spielausbau Phase 15](../2026-12-24_spielausbau/phase-15-klang.md) | Welt-Audio nach `ASSET_REQUIREMENTS.md` erzeugen und anhören |
| Abspielsymbol an Dialog und Frage | [Spielausbau Phase 3](../2026-12-24_spielausbau/phase-3-weltbildschirme.md) und [Phase 4](../2026-12-24_spielausbau/phase-4-aufgaben.md) | **Lücke:** automatisches einmaliges Abspielen nach bewusstem Erststart, dauerhaft sichtbarer Lautsprecher (≥ 48 × 48 CSS-px) direkt an **jeder** Text- und Antwortoption, getrennt von der Auswahlfläche, sowie Prüflauf für stabile Text-ID↔Voice-Asset-Zuordnungen |
| Dynamische Aufgaben mit passender Aufnahme | [Persönliche Aufgaben Phase 5](../2026-12-22_persoenliche-aufgaben/phase-5-aufgabentypen.md) | Prüfen, ob Options-Audio ebenfalls dynamisch aus Datenpools gezogen wird |
| Drei neue Eventtypen (`sound_hunt`, `word_loom`, `scene_instruction`) | Noch nicht vorhanden | Eigene Phasen nach der Checkliste im [Spielausbau](../2026-12-24_spielausbau/README.md#checkliste-je-neuem-eventtyp) |
| Adaptive Regie per MCP (`get_skill_evidence`, `propose_learning_plan`) | Überschneidet sich mit `get_learning_results` und `save_task_set` aus [Persönliche Aufgaben](../2026-12-22_persoenliche-aufgaben/README.md) | **Nicht doppelt bauen:** bestehende Planung um Modus-Trennung (gehört/begleitet vs. selbst gelesen), Filter gegen Tonausfälle und die sechs Lexoria-Kompetenzbereiche erweitern |
| Buchstabenfolge als Konfiguration und Papier-Schreibhinweis | Noch nicht vorhanden | Im Rahmen der Detailplanung mit [Persönliche Aufgaben](../2026-12-22_persoenliche-aufgaben/README.md) festlegen |
| Abnahmetest ohne Lesekenntnisse | Noch nicht vorhanden | Blind-Navigation mit verdeckter Schrift, Doppelklick- und Doppelstimmen-Prüfung, getrennte Ergebnisse gehört vs. gelesen |

## Nächster Schritt bei Planungsstart

Vor der Umsetzung von [Persönliche Aufgaben per MCP](../2026-12-22_persoenliche-aufgaben/README.md) diese Lücken als Ergänzung in dessen Phasen einarbeiten und danach die drei neuen Eventtypen samt Lexoria-Weltaufbau als eigene Phasen anhängen.
