# Lexoria – Die Nacht der verlorenen Namen (Einordnung)

**Stand 24.12.2026 · Konzept vorgemerkt, nicht freigegeben, nicht begonnen.**

**Basis:** Entscheidung Sascha vom 24.12.2026: Lexoria wird hinten angestellt und komplett nach dem [Nachtatelier, Kapitel 1](../2026-12-22_nachtatelier-kapitel-1/README.md) (N1–N7) zusammen mit [Persönliche Aufgaben per MCP](../2026-12-22_persoenliche-aufgaben/README.md) geplant. Die laufende Umsetzung im Verwalter (Nutzerverwaltung M3a, Spielausbau S1–S17, Nachtatelier N1–N7) bleibt unverändert.

Vollständiges Weltkonzept: [Lexoria.md](Lexoria.md). Der dort genannte Querverweis auf `Numeria.md` liegt noch nicht im Repository.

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
