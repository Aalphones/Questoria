# Lernprofile und angepasste Schwierigkeit (M3e)

**Archiviert am 31.12.2026.**

Stand 28.12.2026. Baut auf [Persönliche Aufgaben](../2026-12-22_persoenliche-aufgaben/README.md) auf (Lernziele, Ergebnisse je Profil). Grundlage: [ADR-056](../../../decisions/056-lernen-als-eigene-ausbaulinie.md), Masterplan § 6.5.

Ziel: Das Spiel wählt ohne KI leichtere oder schwerere Aufgaben und wiederholt schwache Lernziele. Entschieden von Sascha am 28.12.2026: Die Anpassung rechnet das Spiel selbst, ohne Bestätigung.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 11 | [Stufen und Lernstand speichern](phase-11-grundlage.md) | standard | complete |
| 12 | [Das Spiel passt an](phase-12-anpassung.md) | heikel (Ziehung, Fortsetzen und Spielstand hängen untrennbar zusammen) | complete |
| 13 | [Lernprofile sehen und steuern](phase-13-uebersicht.md) | standard | complete |
| 14 | [Toolkit und Auslieferung](phase-14-auslieferung.md) | standard | complete |

Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md) und [AGENTS.md](../../../../AGENTS.md). A = `frontend/src/app`, B = `backend/src`, T = `data/_authoring`.

## Umplanung 30.12.2026

Von Sascha entschieden, geht Kontrakt und Phasendateien vor.

- Phase 11 und 12 laufen in einer Station.
- Es wird nur knapp geprüft: Lint, Build, neue Migration an der Wegwerf-Datenbank, die drei Stufenfälle per Probeskript. Kein Browser-Durchspielen.
- Es entstehen keine Beispiel-, Probe- oder Testwelten; die Lernwelt wird nicht aktualisiert.
- Phase 14 ist der Abschluss aller drei Pläne: Toolkit für Stufen, Hilfen und `spoken_everything`, Auslieferung aller offenen Stände seit `7c85e7bf` (Backend vor Frontend, ohne Sicherung, Migrationen per Diagnose prüfen), Pläne archivieren, `STATE.md`, Masterplan § 9, Glossar, Code-Map. Der Lauf aus Claude und ChatGPT und der Gerätetest werden als offene Abnahme notiert.

## Kontrakt

**Abgleich 30.12.2026 mit `942ff53`.** Phase 11 erweitert das vorhandene Lernprotokoll und den Leitfaden aus Migration 052 mit der nächsten freien Migration nach den Aufgabensätzen. Phase 12 bindet Stufen und fällige Wiederholungen an denselben Lauf wie `taskSets`. Beim Fortsetzen bleiben Aufgaben, Reihenfolge und Teilantworten erhalten, auch bei geänderter Regel. Direktpartien ohne Missionspools sowie freie Aktionen ohne Lernziel beeinflussen die Anpassung nicht. Phase 13 unterscheidet im Lernstand Lesen, Hören und Hilfen und prüft die Rechte getrennt vom Bearbeiten fremder Welten. Phase 14 prüft das private Folgerelease der Lernwelt mit Stadtbeitrag und bereits vorhandenen Spielständen.

- Pool-Eintrag (Schema v2, optional): `stage` 1 (leicht), 2 (mittel, Vorgabe), 3 (schwer); `help_text` und `help_audio_path`.
- `GET /api/profiles/{profileId}/learning-state?world_id=…` → `{"objectives": [{"objective_id", "title", "recent": [{"correct", "retries", "mode", "stage", "occurred_at"}], "rule": "auto"|1|2|3}]}`, höchstens 8 Ergebnisse je Lernziel, ohne solche mit `audio_failed`. Das Backend liest nur, es wertet nicht (Critical Rule 8).
- Betreiber-Routen mit Sitzungsprüfung, Nichtbetreiber erhalten 404: `GET /api/admin/profiles/{profileId}/learning-state` liefert den weltübergreifenden Stand, `PUT /api/admin/profiles/{profileId}/learning-rules/{objectiveId}` mit `{"rule": "auto"|1|2|3}` setzt die Regel. Die Stufe rechnet der Browser mit `stageFor`.
- `learning_results` bekommt `stage`. Neue Tabelle `learning_rules`: PK `(profile_id, objective_id)`, `rule`, `updated_by`, `updated_at`, Cascade am Profil.
- MCP: `get_learner_profile(profile_id)` (`learning:read`), `set_learning_rule(profile_id, objective_id, rule)` (`learning:write`), Zugriff über `Access::learner`.

## Regeln der Anpassung (im Browser, `services/learning-adapt.ts`, reine Funktionen)

- Startstufe 2. Ausgewertet werden je Lernziel die letzten 5 Ergebnisse der aktuellen Stufe, `mode` `assisted` zählt nicht.
- Ab 5 Ergebnissen mit mindestens 4 auf Anhieb richtigen: eine Stufe höher. Ab 3 Ergebnissen mit höchstens 1 auf Anhieb richtigen: eine Stufe tiefer.
- `rule` 1, 2 oder 3 setzt die Stufe fest.
- Stufe 1 zeigt die Hilfe (`help_text` mit Aufnahme) sofort, sonst nach dem ersten Fehlversuch.
- Wiederholung: Ein Lernziel, dessen letztes Ergebnis nicht auf Anhieb richtig war, stellt beim nächsten Ziehen aus einem passenden Pool mindestens eine Aufgabe.
- Gibt es nicht genug Einträge der Stufe, wird aus den nächstgelegenen Stufen aufgefüllt. Die Mission bleibt immer spielbar.
- Ohne Lernziel, ohne Netz oder in der Vorschau: Verhalten wie heute.

## Finale Abnahmekriterien

- [ ] Ein Profil mit vier von fünf richtigen Antworten bekommt beim nächsten Start schwerere Aufgaben, eines mit Fehlern leichtere samt Hilfe. Ein zweites Profil bleibt unberührt.
- [ ] Neuladen und Fortsetzen zeigen dieselben Aufgaben.
- [ ] Der Betreiber sieht je Spieler die Lernziele mit Stufe und kann eine festsetzen.
- [ ] Welten ohne `stage` und ohne Lernziele verhalten sich wie vorher.

## Von mir gesetzt

- Drei Stufen statt stufenloser Werte: Autoren können sie befüllen, die Regel bleibt erklärbar.
- Schwellen 4 von 5 und 1 von 3 sind Startwerte und stehen als Konstanten an einer Stelle.
- Die gewählte Lernstufe im Spielstand bleibt unangetastet.
- Angepasst wird nur, was aus Pools gezogen wird.

## Summary

Lernstufen, Hilfen, Wiederholung und Betreiberübersicht sind ausgeliefert.

## Files touched

Lernprofil- und Betreiber-Routen, Lernstand-Blatt, Spielstandbindung, Lernleitfaden und Autorentoolkit.

## Commits

7c3ca152, 448f3fdc, 5358bdb1.

## Deviations from plan

Beispielwelten entfielen. Auslieferung und Archivierung sind abgeschlossen, die persönliche Spielabnahme steht aus.

- Phase 13: `learning-state` liefert zusätzlich `title`; die Betreiber-Routen liegen unter `/api/admin/profiles/{profileId}/…`.

## Follow-ups

Automatische Stufenwechsel, Fortsetzen und Kompatibilität mit alten Welten wurden im produktiven Spiel nicht geprüft. Bedienung per Tastatur und bei 390 px Breite ist ebenfalls offen.


## Erweiterung aus Konzept V2 (31.12.2026)

Die abgeschlossenen Phasen 11–13 bleiben die Grundlage. `learning_results.evidence`, `help`, optional `game_stage`, der getrennte `evidence_recent`-Lesefenster und explizite `EventOutcome.learningEvidence`-Antworten verhindern, dass Spielausgänge, Zufall, Auslassungen, Hilfen oder Tonfehler als falsche fachliche Antwort bewertet werden. Historische direkte Antworten bleiben lesbar, andere Legacy-Ereignisse sind Spielaktivität. Ein Lernbeleg gehört zu einem eindeutig auflösbaren Lernziel. `help_kind:orientation` bedeutet Bedienerklärung, `hint` fachliche Hilfestellung; niedrige Lernstufen brauchen auch unbeeinflusste Prüfmöglichkeiten. Das Profil erhält getrennt `game_rule`; optionale vollständige Weltzuordnung `difficulty_levels[].game_stage` 1–3 wählt nur Mechanikvarianten. Die tatsächliche Variante wird in `StoredRun.gameProfile` eingefroren, während fachliche Pools weiter `stage` und `stages` verwenden. Alte Welten, Saves und bisherige Regel-API bleiben lesbar. `tools/learning/runtime-probe.ts` und `evidence-reader-probe.php` prüfen die bestehenden Eintrittspunkte; kein zusätzliches Spieltestwelt-/Browserverfahren. Nutzer-Rollout und persönliche Spielabnahme bleiben getrennt von technischem Patchnachweis.
