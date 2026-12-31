# Lexoria – Die Nacht der verlorenen Namen (Einordnung)

**Stand 24.12.2026 · Erstes Gebiet ausgeplant am 28.12.2026: [Plan der Schwesterwelten](../../archive/2026-12/2026-12-28_schwesterwelten/README.md).**

**Basis:** Entscheidung Sascha vom 24.12.2026: Konzept nur festhalten, **Planung separat nach Abschluss der laufenden Umsetzung**. Die laufende Umsetzung im Verwalter ([Nutzerverwaltung](../../archive/2026-12/2026-12-22_nutzerverwaltung/README.md) M3a, [Spielausbau](../../archive/2026-12/2026-12-24_spielausbau/README.md) M3b, [Nachtatelier, Kapitel 1](../../archive/2026-12/2026-12-22_nachtatelier-kapitel-1/README.md) M3c) bleibt unverändert. Direkt danach sollen [Lexoria](Lexoria.md) und das Schwesterkonzept [Numeria](../2026-12-24_numeria/README.md) soweit möglich **parallel** entstehen — auf gemeinsamer Basis mit [Persönliche Aufgaben per MCP](../../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md).

Zum [vollständigen Weltkonzept](Lexoria.md) und zum [Schwesterkonzept Numeria](../2026-12-24_numeria/README.md).

## Gemeinsame Basis und Parallelisierung mit Numeria

**Langzeitmotivation ist Teil des ersten spielbaren Gebiets.** [Lexorias Erinnerungskarten](Lexoria.md#sterne-erinnerungskarten-und-medaillen) und [Numerias Laternenkarten](../2026-12-24_numeria/README.md#sterne-laternenkarten-und-medaillen) nutzen dieselbe [Fortschrittsanzeige und Vergabe](../../../data/_authoring/README.md#sterne-fortschritt-und-sammelziele). Beide Welten planen je zwölf Karten, sechs Gebietsmedaillen und bis zu 36 Sterne. Hilfe öffnet den ganzen Weg.

Beide Konzepte teilen denselben Abschnitt „Vertonung und Bedienung ab dem ersten Schultag“ (Auto-Play nach bewusstem Erststart, 48 × 48 CSS-px Lautsprecher je Text/Option — gegenüber 44 px beim geplanten `read-aloud-button` in [Spielausbau Phase 1/4](../../archive/2026-12/2026-12-24_spielausbau/README.md) —, getrennte Auswahlflächen, Prüflauf Text-ID↔Voice-Asset) sowie dieselbe adaptive MCP-Schnittstelle. Diese Grundlage entsteht einmal gemeinsam; die Weltinhalte und die jeweiligen drei neuen Eventtypen (Lexoria: `sound_hunt`, `word_loom`, `scene_instruction`; Numeria: `split_tray`, `ten_frame_dock`, `mirror_tiles`) lassen sich danach unabhängig und parallel bauen.

### 🥚 Easter Eggs (Spoiler für Autoren)

Die [Tänze und versteckten Szenen von Lexoria](Lexoria.md#jubel-und-easter-eggs) und [Numeria](../2026-12-24_numeria/README.md#jubel-und-easter-eggs) gehören schon zum ersten spielbaren Gebiet. Jede Welt hat sechs freiwillige Entdeckungen. Die gemeinsame Wiedergabe entsteht einmal, die Figuren und Pointen je Welt.

## Abgleich mit Bestand und laufenden Plänen

| Baustein aus Lexoria | Stand heute / laufende Pläne | Noch zu planen |
|---|---|---|
| Figurenjubel und Easter Eggs | Die Ergebnisansicht zeigt die Auszeichnungen nacheinander. | Die [gemeinsame Feier](../../../data/_authoring/README.md#erfolgsanimationen-und-easter-eggs) und separat bedienbare Entdeckungen auf der Karte einplanen. Tiko und Luma mit ihren eigenen Bewegungen, Requisiten und ruhigen Schlussbildern ausstatten. |
| Sterne und Fortschritt | Sternwertung und Bestwert existieren. [Spielausbau Phase 4](../../archive/2026-12/2026-12-24_spielausbau/phase-4-aufgaben.md) sieht Punkte bei mehreren Aufgaben vor. | Durchgehenden Balken, Sternplätze und hörbares Sammelziel für beide Welten einmal im gemeinsamen Spielrahmen einplanen. |
| Erinnerungskarten und Medaillen | [Sammlung](../../archive/2026-12/2026-12-24_spielausbau/phase-3-weltbildschirme.md) und Vergabe existieren. | Für jede Mission das Kartenbild, für jedes Gebiet das Symbol und für jedes Stück die Sprachclips erzeugen, verknüpfen und die Vergabe prüfen. |
| Erste Episode „Echos im Nebel“ (`dialog`, `reveal`, `multiple_choice`, `reward`) | Alle vier Eventtypen existieren bereits (`frontend/src/app/models/content.types.ts`) | Inhalt, Bilder und Sprachclips erstellen |
| Weitere vorhandene Eventtypen (`word_match`, `sorting`, `image_search`, `generate`) | Alle vier existieren bereits | – |
| Musik und Geräusche | [Spielausbau Phase 15](../../archive/2026-12/2026-12-24_spielausbau/phase-15-klang.md) | Welt-Audio nach `ASSET_REQUIREMENTS.md` erzeugen und anhören |
| Abspielsymbol an Dialog und Frage | [Spielausbau Phase 3](../../archive/2026-12/2026-12-24_spielausbau/phase-3-weltbildschirme.md) und [Phase 4](../../archive/2026-12/2026-12-24_spielausbau/phase-4-aufgaben.md) | **Lücke:** automatisches einmaliges Abspielen nach bewusstem Erststart, dauerhaft sichtbarer Lautsprecher (≥ 48 × 48 CSS-px) direkt an **jeder** Text- und Antwortoption, getrennt von der Auswahlfläche, sowie Prüflauf für stabile Text-ID↔Voice-Asset-Zuordnungen |
| Dynamische Aufgaben mit passender Aufnahme | [Persönliche Aufgaben Phase 5](../../archive/2026-12/2026-12-22_persoenliche-aufgaben/phase-5-aufgabentypen.md) | Prüfen, ob Options-Audio ebenfalls dynamisch aus Datenpools gezogen wird |
| Drei neue Eventtypen (`sound_hunt`, `word_loom`, `scene_instruction`) | Noch nicht vorhanden | Eigene Phasen nach der Checkliste im [Spielausbau](../../archive/2026-12/2026-12-24_spielausbau/README.md#checkliste-je-neuem-eventtyp) |
| Adaptive Regie per MCP (`get_skill_evidence`, `propose_learning_plan`) | Überschneidet sich mit `get_learning_results` und `save_task_set` aus [Persönliche Aufgaben](../../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md) | **Nicht doppelt bauen:** bestehende Planung um Modus-Trennung (gehört/begleitet vs. selbst gelesen), Filter gegen Tonausfälle und die sechs Lexoria-Kompetenzbereiche erweitern |
| Buchstabenfolge als Konfiguration und Papier-Schreibhinweis | Noch nicht vorhanden | Im Rahmen der Detailplanung mit [Persönliche Aufgaben](../../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md) festlegen |
| Abnahmetest ohne Lesekenntnisse | Noch nicht vorhanden | Blind-Navigation mit verdeckter Schrift, Doppelklick- und Doppelstimmen-Prüfung, getrennte Ergebnisse gehört vs. gelesen |

## Nächster Schritt bei Planungsstart

Vor der Umsetzung von [Persönliche Aufgaben per MCP](../../archive/2026-12/2026-12-22_persoenliche-aufgaben/README.md) diese Lücken als Ergänzung in dessen Phasen einarbeiten und danach die drei neuen Eventtypen samt Lexoria-Weltaufbau als eigene Phasen anhängen.
