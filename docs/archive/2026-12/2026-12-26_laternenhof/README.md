# Laternenhof – Licht für den Heimweg

**Abgeschlossen am 28.12.2026**, auf questoria.info veröffentlicht, mit offenen Abnahmen (siehe [Follow-ups](#follow-ups)). Freigegeben am 26.12.2026, am selben Tag um die Phasen 4 bis 10 erweitert. Alle Phasen liegen vor dem Nachtatelier. Die bestehende private Welt Laternenhof und die gleichnamige Vorlage werden zusammen überarbeitet. Der Auftrag umfasst Spieloberfläche, spielbare Inhalte, Bilder, deutsche Aufnahmen und Regeln für neue Welten.

| Phase | Ergebnis | Einstufung | Status |
|---|---|---|---|
| [1](phase-1-karten.md) | Planet, weite Weltkarte und Rückweg | heikel | complete |
| [2](phase-2-abenteuer.md) | Geschichte, Laufanimation, ausgestattete Level und Lichterfolge | heikel | complete |
| [3](phase-3-feier-stadt.md) | Feier, Stadt, Kartenbilder und Autorenregeln | standard | complete |
| [4](phase-4-galaxie-kapitel.md) | Galaxie mit Weltinseln und Kapitelauswahl | heikel | complete |
| [5](phase-5-pfad-banner.md) | Kapitelpfad mit Knotenarten und Level-Banner | heikel | complete |
| [6](phase-6-bilder-auslieferung.md) | Laternenhof-Bilder, erste Auslieferung, Saschas Blick | standard | complete |
| [7](phase-7-trophaeen-belohnung.md) | Eigene Belohnung je Trophäe | heikel | complete |
| [8](phase-8-hof-boss.md) | Hof: Boss-Level und Truhen | heikel | complete |
| [9](phase-9-daecher.md) | Dächer: zwei neue Level | heikel | complete |
| [10](phase-10-regeln-abschluss.md) | Verbindliche Regeln, Auslieferung, Abschluss | standard | complete |

## Erweiterung vom 26.12.2026: drei Ebenen

Sascha ist mit Galaxie, Welt- und Gebietskarte technisch und optisch unzufrieden und gibt drei [Vorlagen](artifacts/README.md) vor: Galaxie aus einzelnen Weltinseln mit Fußfeld, Kapitelauswahl aus Hochformatkarten mit Trophäenstand, Kapitel als Knotenpfad mit Level-Banner. Verbindlich in [ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md) und [Gestaltung](artifacts/gestaltung.md). Die Phasen 4 bis 10 setzen das nach Phase 3 um.

Von Sascha entschieden:

- Laternenhof wächst auf drei Level je Kapitel.
- Die drei Sterne werden Trophäen; jede Trophäe hat eine eigene Belohnung.
- Aufbau und Stil folgen den Vorlagen, die Welt wirkt durch ihre Bilder.
- Kein Shop, kein Überspringen, keine Zeitsperren.
- Kein Klickdummy, direkt bauen; erster Blick nach der Auslieferung in Phase 6.
- Am Ende wird ausgeliefert und der Laternenhof veröffentlicht, die Sichtbarkeit bleibt privat.

Von mir gesetzt:

- Die Lage von Inseln und Knoten berechnet das Spiel, damit keine Welt das Muster verfehlen kann. Kartenkoordinaten bleiben im Format, ohne Wirkung.
- Die Weltinseln entstehen mit FLUX.2 aus einer festen Blickwinkel-Vorlage und werden freigestellt.
- „Los geht's!“ führt immer in die Kapitelauswahl, auch bei nur einem Kapitel.
- Schon erreichte Trophäen werden nicht nachvergütet.
- Die Leitfäden auf dem Server werden in Phase 10 mitgeändert.

Risiken:

- Das gestern gebaute Panorama und die Kachelkarte aus Phase 1 entfallen; nur Gebietsbilder und Rückweg-Gedanke bleiben.
- In der Galaxie ist derzeit nur der Laternenhof sichtbar. Eine Insel zwischen dunklen Wolken wirkt leerer als die Vorlage.
- Wer den Hof schon geschafft hat, muss vor dem Turmkapitel den neuen Boss spielen.
- Am unsichersten: ob die erzeugten Bilder die Detailtiefe der Vorlage erreichen (Prüfung: mehrere Fassungen in Phase 6, Saschas Blick), ob Knotenpfad und Banner auf dem Telefon hochkant tragen (Prüfung: Fotos bei 390 × 844 in Phase 5), ob Trophäenpakete die Wirtschaftsprüfung stören (Prüfung: `validate_draft` Stufe `full` in Phase 7).

## Gemeinsamer Stand und Vertrag

- Vor Änderungen mit Questoria die aktive Version der eigenen privaten Welt „Laternenhof“, zugehörige Entwürfe und Änderungen prüfen. Auf dem aktuellen Inhalt aufsetzen. Einen gemeinsamen Entwurf mit dem Zweck „Laternenhof – Licht für den Heimweg“ und Versionsprüfung fortführen. Kennungen und Revisionen nur in der privaten Übergabe festhalten. Den alten Release und fremde Änderungen erhalten.
- Vorlage unter `data/_authoring/examples/laternenhof/` mit relativen Mediennamen pflegen. Die entsprechenden Objekte im Entwurf per MCP aktualisieren. Vorhandene Objekt-, Missions-, Karten- und Fundkennungen erhalten. Die Vorlage enthält Erstellungsbefehle und darf deshalb nicht unverändert auf die bestehende Welt angewendet werden. Bildstil aus `world.art_style` wörtlich übernehmen, Herkunft und Rechte in `medien.json` und am Medium pflegen. Alle Adressen aus Welt, Release bzw. Vorschau und Asset-ID bilden.
- Phase 1 nutzt `galaxy_entry.cover` (cover), `world.arc_overview.tiles[].background` (map), `stages[].illustration` und `maps[].nodes[].illustration`. Die Kamera rechnet Prozentwerte in Kachelkoordinaten um. Die Gebietsansicht verlinkt auf `/theme/:themeId/timeline`.
- Phase 2 ergänzt in Schema v2 und `PlatformerLook.tiles` optionale Schlüssel `platform`, `solid`, `chimney`, `crate`, `glow` und `gutter` in der bestehenden Form `{prop: Datei}`. Die alte Form bleibt für ältere Releases lesbar. Keine neue Spielregel im Backend. Vor dem Hochladen die vom Server akzeptierte Schemaversion prüfen. Bei abweichendem Stand den vollständigen Entwurf lokal prüfen und die betroffenen MCP-Schritte nach Freigabe der Auslieferung nachholen. Keine unbekannten Felder veröffentlichen.
- Phase 3 führt im Frontend neben den Textzeilen den tatsächlichen Zugang je Rohstoff als `{ id: string, amount: number }` aus der Buchung bis zur Ergebnisansicht. Die Aufnahme kommt aus `reward.package.feedback_asset_id`, Stadttexte aus `building.description_audio_path`, Boden und Weg aus `base.ground_asset_id` und `road_asset_id`. Keine Änderung des Spielstandsformats.

## Gesetzte Entscheidungen

- Die Sammelkarten zeigen randfüllende Motive. So braucht die Vorlage keine Sprachfassung je Bild. Eine beschriftete Variante bleibt für andere Welten zulässig, wenn die Schrift fertig im Bild steht.
- Mika läuft in M2 und M3 durch eine Tür, löst eine kurze Bildfrage und läuft im nächsten Abschnitt weiter. Danach folgt die Lichterfolge bzw. das Memory. Damit bleiben je zwei gewertete Aufgaben möglich. Beim ersatzlosen Entfall der Tore bliebe je eine Aufgabe. M1 behält seine beiden Knopffunde.
- Die Phasen 1 bis 3 enden bei einem geprüften Entwurf und dem Repository. Auslieferung und Veröffentlichung sind für die Phasen 6 und 10 freigegeben. Keine Änderung der Sichtbarkeit.
- Die Kartenansicht aus Phase 1 wird durch [ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md) ersetzt.

## Abnahmekriterien für das Gesamtergebnis

- [ ] Vom beschrifteten Planeten bis in beide Gebiete und zurück bleibt der Weg auf Touchscreen und Desktop klar. Das Panorama vermittelt Entfernung und zeigt erkennbar anklickbare Ziele. *Offen: Das Panorama ist durch ADR-057 ersetzt; der Weg zurück ist nicht am Gerät geprüft.*
- [ ] Ein Kind kann Mika und Glim kennenlernen, ohne Lesen laufen, die Aufgaben lösen, die Belohnung erkennen und den Nutzen eines Gebäudes verstehen. Die letzte Szene beantwortet die Frage vom Anfang. *Offen: Sascha spielt selbst.*
- [ ] Alle drei Missionen verwenden vollständige Lauf- und Spielbilder. Kein Schilderrätsel, kein leerer Kartenbanner und keine vorgelesene Regieanweisung beim Sieg. *Offen am Bildschirm.*
- [ ] Vorlage, Autorenanleitung, validierter Entwurf und Medien stimmen überein. Das Spiel bleibt für bestehende Welten und Spielstände nutzbar. *Teilweise: Vorlage, Anleitung und Release tragen denselben Stand. Ein begonnener alter Spielstand und neun WebP-Bestandsmotive sind nicht geprüft.*
- [ ] Galaxie, Kapitelauswahl und Kapitelpfad erfüllen jeden Punkt der [Gestaltung](artifacts/gestaltung.md) auf Telefon quer, Telefon hoch und Desktop. *Offen: Sascha hat die Bilder in Phase 6 freigegeben; die drei Formate sind nicht Punkt für Punkt auf dem Server geprüft.*
- [ ] Der Laternenhof hat auf questoria.info zwei Kapitel mit je drei Hauptmissionen samt Boss, je eine Truhe und je Level drei Trophäen mit eigener Belohnung. *Teilweise: Hof mit sieben Leveln samt Boss und drei Truhen, Turm und Dächer mit drei Leveln samt Boss und einer Truhe. Eigene Belohnung je Trophäe haben sechs der zehn Level; den vier Hof-Leveln aus dem Stadtausbau fehlen die Pakete für Trophäe 2 und 3.*
- [x] `AGENTS.md`, Autorenregeln und Server-Leitfäden schreiben das Muster verbindlich vor. *Belegt im [Report-Back Phase 10](phase-10-regeln-abschluss.md#report-back).*

## Offene Prüfungen

- Kartenränder und Gesten wurden bei fünf Fenstergrößen lokal geprüft. Die Abnahme mit echtem Touchscreen und dem privaten Entwurf steht aus.
- Die Wege, die Wiederaufnahme der Lichterfolge und die einmalige Buchung der drei Glasstellen sind lokal geprüft. Vor der Aktivierung einen begonnenen Spielstand des früheren Releases abgleichen.
- Die neuen Aufnahmen und Bilder aus Phase 2 sind geprüft. Der private Entwurf besteht die Vollprüfung mit dem bisherigen Server-Schema. Nach der Auslieferung die [sechs Kachelbilder ergänzen](FINDINGS.md), erneut vollständig validieren und in der angemeldeten Vorschau durchspielen.

## Summary

Galaxie aus Weltinseln, Kapitelauswahl und Kapitelpfad sind gebaut und für jede Welt verbindlich. Der Laternenhof hat zwei Kapitel mit Boss und Truhen, neue Bilder und an sechs Leveln eigene Belohnungen je Trophäe.

## Files touched

Oberfläche unter `frontend/`, Schema und Prüfungen unter `backend/` und `data/_authoring/`, Regeln in `AGENTS.md`, `docs/design/` und ADR-057, Inhalte auf questoria.info.

## Commits

In den Report-Backs der Phasen.

## Deviations

Die Trophäenverweise aus Phase 7 wurden erst in Phase 10 eingetragen. Zwischen den Phasen hat der Stadtausbau weitere Hof-Level ergänzt. Die Gestaltungsregeln liegen jetzt in `docs/design/ebenen.md`, ohne die fremden Bildschirmfotos.

## Follow-ups

- Pakete für Trophäe 2 und 3 an den vier Hof-Leveln aus dem Stadtausbau.
- Am Gerät: Galaxie und Pfad in drei Formaten, Banner und „Neue Trophäe“, begonnener alter Spielstand, Tabwechsel, neue Sprachaufnahmen, Jubelton, Pflastermuster, neun WebP-Bestandsmotive. Wäschesturm, Truhen, Dachgärten und Uhrwerkstube spielt Sascha.
- Die zwölf Trophäenpakete an sechs Missionen haben keine gesprochene Ansage (`feedback_asset_id`).
