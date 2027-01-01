# Spielmechaniken für drei Kapitel

Plan freigegeben am 01.01.2027. Grundlage ist master `384b77ca`, abgeglichen mit den verfügbaren Questoria-Ereignissen und dem gemeldeten Desktop-Worker 1.1.10. [Kapitelabdeckung und Quellen](kapitel.md) · [Musikbefund](phase-8-musik.md) · [Berechnete Kampfdauer](phase-2-taktik.md).

| Phase | Ergebnis und erster spielbarer Ausschnitt | Nach | Aufwand | Status |
|---|---|---|---|---|
| [1](phase-1-kampagne.md) | Gemeinsame Bühne, Eingabe und MCP-Profile am kampffreien Einstieg mit Freischaltungen und Seitenweg | – | standard | pending |
| [2](phase-2-taktik.md) | Gezielte Fähigkeiten, sechs Plätze und dauerhaft faire Kosten | 1 | standard | pending |
| [3](phase-3-bewegung.md) | Turm auf und ab, Schwingen und Ziehen mit einer Verbindung | 1 | heikel | pending |
| [4](phase-4-verfolgung.md) | Zwei Lösungswege, Verfolgung, Flut und Begleiter | 3 | standard | pending |
| [5](phase-5-segeln.md) | Boot auf Wellen, Rückwärtsdrift, Flucht und angekündigte Geschosse | 4 | standard | pending |
| [6](phase-6-schutz-wissen.md) | Bewegtes Schutzziel, freiwilliges Wissen und Sammlung | 1 | standard | pending |
| [7](phase-7-atelier.md) | Begehbare Werkstatt, Rückkehr zum Spiel und eigenes Bild im späteren Level | 3, 6 | standard | pending |
| [8](phase-8-musik.md) | [Vier Audio-Piloten mit direkter Worker-Integration je Erfolg](audio-piloten.md), durchgehende Musik und Bühnensteuerung | 1 | standard | pending |
| [9](phase-9-piloten.md) | Zusammenspiel und Abnahme der drei Kapitelprofile | 2, 4, 5, 6, 7, 8 | standard | pending |

## Gemeinsamer Vertrag

**[Gemeinsame Kerne und Gestaltung über MCP](kerne-und-mcp.md) gelten für jede Phase.** Gleiches Verhalten wird einmal im zuständigen Kern umgesetzt. Mechanikprofile verbinden diese Funktionen. Agenten wählen und gestalten Varianten über die von Questoria gelieferten Schemata. Die Bühne und die Aktionssteuerung beginnen mit Phase 1, weitere gemeinsame Funktionen entstehen beim ersten konkreten Einsatz.

- Umfang sind generische Erweiterungen und kurze Laborlevel mit eigenen neutralen Motiven. Die Kapitelnummern bezeichnen Anforderungen. Die neutralen Audiovergleiche und die Integration bestandener Modi sind Teil von Phase 8. Produktion von Film- und Serieninhalten, Kapitelaufnahmen, Veröffentlichungen und Änderungen an Weltentwürfen sind eigene Aufträge. Vor solcher Produktion stehen die Prüfung der Quellen, der bereitgestellten Vorlagen und der Medienfreigaben.
- Die vorhandenen V2-Ereignisse erhalten optionale, voneinander unabhängige Profile. Ohne Profil gilt der bisherige Pfad inklusive seiner Speicherform. Die Wahl treffen die jeweiligen Komponenten. Zuordnung über `features/episode/event-type-map.ts`, keine Sonderfälle für Weltnamen oder einzelne Level. Der Browser wertet Spielregeln aus. PHP prüft Struktur, Referenzen, Zugriffe und Speichergrenzen.
- Pfade im Plan beziehen sich auf `frontend/src/app/`, Ereignisordner auf `features/events/`, PHP-Prüfer auf `backend/src/Authoring/`. Für jede Phase gelten `AGENTS.md`, `docs/conventions/{angular,typescript,css,php,testing}.md`, `docs/mechanics/polish/mobile-input.md` sowie die [Bedienregeln](bedienung.md). Zusätzliche externe Fehlerklassen waren nicht zugänglich. Konkrete Grenzfälle stehen in den Phasen.
- Je Formatänderung im selben Commit Konfiguration, Auslieferung, Vorschau, Medienauflösung und Autorenhilfe abgleichen. Betroffen sind `data/_authoring/schemas/v2/{content.schema.json,catalog.json,mechanics.json}`, `data/_authoring/JSON_SCHEMA_REFERENCE.md`, Beispiele, `backend/src/Mcp/ContentSchemaCatalog.php`, `MissionFlow.php`, `VisualReadiness.php`, `backend/src/Services/ContentReader.php`, `models/content.types.ts` und die jeweilige Laufzeitprüfung. Nur wirksame Fähigkeiten anbieten. Beim Rollout müssen Leser und Spielstandprüfung das Format vor dem ersten neuen Inhalt verstehen.
- Speichergrenze ist der bestätigte Spielschritt. `EpisodeRun.bindFinish` bindet das Ergebnis an den aktuellen Schritt. `RunStoreService` und `services/world-actions.ts` prüfen Lauf, Revision, erwarteten Stand und bei Kampf und Fahrt die nachvollzogene Eingabefolge. Ein abgelehnter Schreibversuch bleibt wiederholbar. Keine Vorabvergütung. Neue Daten klein, versioniert und an Profil, Welt, Release, Mission und Konfiguration gebunden. Keine Bilder, ausführbaren Skripte oder Physikspeicher im Spielstand.
- Die erste spielbare Fassung jeder neuen Bedienweise früh in der geschützten Vorschau zeigen. Erst nach Rückmeldung die weiteren Varianten ausbauen. Kein automatischer Produktivdeploy. Phasen sind nacheinander ausführbar. Die Spalte „Nach“ nennt technische Voraussetzungen.

## Finale Abnahmekriterien

- Für jeden ausgebauten Kern sind zwei spielbare Varianten mit gemeinsamer Implementierung belegt. Ein Agent kann die zweite Variante allein über MCP konfigurieren, gestalten, speichern, validieren und in der Vorschau prüfen. Kein neuer Programmcode pro Variante.

- Die [Zuordnung](kapitel.md) deckt jede der 18 Stationen einschließlich beider Nebenmissionen und je 24 Abenteuerlevel ab. Für jede benötigte Kombination existiert eine gültige V2-Konfiguration oder eine belegte reine Inhaltslösung.
- Jedes Kapitelprofil ist vom Einstieg bis zur Belohnung mit Touch hoch und quer, allein mit Tastatur und allein mit Standardcontroller bedienbar. Unterbrechung, Gerätewechsel, lokaler Neustart und Neuladen verlieren weder bestätigte Funde noch vervielfachen sie Belohnungen. Eine falsche Wissensantwort und ein fehlendes optionales Medium blockieren keinen Pflichtweg.
- Freie Bewegung, taktische Entscheidungen, freiwilliges Gestalten und geschützte Erzählmomente bleiben erhalten. Die drei Pilotketten erfüllen die Abnahme aus Phase 9. Alte Profile und Spielstände bleiben spielbar. Ein fehlender Geräte- oder Hörnachweis bleibt offen ausgewiesen.

## Von mir gesetzt und Risiken

- Bestehende Spielbühne, Sammlung und Helden-Hub aufnehmen. Eigene Vollbildmenüs pro Mechanik würden Navigation, Fokus und Speichern verdoppeln. Ein eigenes Notenrendering ist für die Kapitelmechanik entbehrlich, da geprüfte Audiodateien austauschbar bleiben.
- 🟡 Höchstes Risiko ist die Kopplung zwischen Spielfigur und bewegtem Anker. Im Turmpilot Pose, Kontakte und Geschwindigkeit vor und nach Pause, Lösen und Wiederaufnahme vergleichen.
- 🟡 Die Kampfdauer ist für vier Begegnungen modelliert. Mit manueller Zielwahl und garantierter Ausrüstung die Runden in Phase 2 neu erfassen.
- 🟡 Timing und Spielgefühl auf echten Geräten sind offen. Im Flut- und Bootspilot Bildzeiten und Eingabeverzögerung auf dem schwächsten verfügbaren Smartphone erfassen, die Musikmarken nach Unterbrechungen gegen die tatsächliche Abspielposition prüfen.

## Summary

## Files touched

## Commits

## Deviations from plan

## Follow-ups
