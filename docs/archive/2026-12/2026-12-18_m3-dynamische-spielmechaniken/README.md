# M3 · Dynamische Spielmechaniken

Teilplan zum [Masterplan § 9, M3](../../../planning/QUESTORIA_2_MASTERPLAN.md). Stand 18.12.2026. Start nach M2 und der gemeinsamen M3-Grundlage für Spielstandrevisionen, stabile Laufkennungen, MissionResult und Belohnungsquittungen. Abschluss vor der M3-Gesamtabnahme. Die Basis und der Story-Fortschritt bleiben eigene M3-Arbeitspakete. Lerninhalte sind optionale Beispiele.

Die Phasen 1–6 entsprechen den Phasen 6–11 im [M3-Gesamtplan](../2026-12-20_questoria-2-m3/README.md). Dessen Speicher-, Konflikt- und Vergabevertrag gilt auch hier. Die lokale Abnahme bleibt von der späteren Betriebsfreigabe getrennt.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Kontext, Datenpools und sichere Referenzen](phase-1-kontext.md) | heikel | complete |
| 2 | [Auswahl, Kombination und bestehende Interaktionen](phase-2-auswahl.md) | heikel | complete |
| 3 | [Runden, Darstellung, Enthüllung und Fortsetzen](phase-3-runden.md) | heikel | complete |
| 4 | [MCP, Validierung und sichere Vergabe](phase-4-autoren.md) | heikel | complete |
| 5 | [Drei Referenzmissionen und Pflichtabnahme](phase-5-missionen.md) | standard | complete |
| 6 | [Dynamische Belohnungen, Bildebenen und Abschluss](phase-6-erweiterungen.md) | standard | complete |

## Kontrakt

- Eine Mission läuft als Episode. Eine optionale Rundenbeschreibung wiederholt einen flachen Abschnitt ihrer Eventliste. Einträge außerhalb laufen einmal. Die Eventkomponenten und die Auswertung bleiben im Browser. Keine zweite Ablaufsteuerung, keine neuen Gameplay-Endpunkte.
- Datenquelle, Auswahl, Kombination, Interaktion, fachliche Prüfung, Präsentation und Vergabe haben getrennte Konfigurationen. Ein weltgebundener `data_pool` liefert Elemente. `generate` und `compose` schreiben typisierte Ergebnisse. Bestehende Komponenten lesen diese vor der Konfigurationsprüfung. `reveal` zeigt ein feststehendes Ergebnis. Neue Typen erst mit verfügbarer Komponente in die Typentabelle aufnehmen. Keine Fachbegriffe oder thematischen Regeln in der Engine.
- Nur explizit deklarierte dynamische Felder der neuen Schemaversion auflösen. Beispiel: `${round.parts}` liefert eine Liste, `Dein Ergebnis ist ${round.result}` einen Text. Der Missionskontext endet mit dem Lauf. Nur die Wiederaufnahme desselben Laufs stellt ihn wieder her. Dauerhafte Ergebnisse laufen über den bestehenden Spielstand und die M3-Quittungen.
- Autorenzugriff ausschließlich über MCP. Entwurf, Vorschau, Release, Spielerprofil und Welt strikt trennen. Schema, Katalog, Beispiele und Toolkit unter `data/_authoring/` mit jeder Formatänderung im selben Commit pflegen. Bestehende Inhalte, alte Spielstände und statische Varianten ohne manuelle Migration laden.
- Je Phase nach [Projektstandard](../../../conventions/testing.md) Lint, Typprüfung, Build und betroffene Abläufe lokal manuell prüfen, mit Ergebnis und reproduzierbaren Eingaben im Report-Back belegen. Keine automatisierten Tests oder Testinfrastruktur. Keine Veröffentlichung, kein Produktivdeploy. Keine Sprachaufzeichnung, zusätzlichen Personendaten, KI-Dienste, Multiplayer-, Diagnose-, Editor-, Konto- oder Inventarneuentwicklung.

## Finale Abnahmekriterien

- [x] Ein Agent erstellt alle drei spielbaren Missionen aus MCP-Beschreibungen und Content allein. Der Wechsel zwischen Welten erfordert keine Codeänderung. Fehler benennen Feldpfad und Abhilfe. — Inhalte vom Coding-Agenten, auf dem Server per Skript über MCP eingespielt.
- [x] Neuladen, Wiederholung, parallele Schreibversuche und Doppelklick ändern weder Auslosung noch bereits bestätigte Vergaben. Selbstbestätigung zählt nie als richtige Antwort.
- [ ] Bestehende Welten und Spielstände bleiben nutzbar. Neue Abläufe funktionieren auf Telefon, Tablet und Desktop, mit Tastatur, Maus, Touch und reduzierter Bewegung. — Tablet nur emuliert, von Sascha am 24.12.2026 als ungeprüft abgenommen.
- [x] Alle Pflichtphasen sind belegt. Beide Erweiterungen folgen danach. Technisch blockierte Erweiterungen mit Ursache und Auswirkung einzeln ausweisen. Abschlussbericht und vollständige Beispieldefinitionen liegen vor. — Beide Erweiterungen gebaut, Beispiele aus `get_schema` und [examples/m3](../../../../data/_authoring/examples/m3/README.md).

## Summary

**Ausgeliefert** (seit 22.12.2026 auf questoria.info): Datenpools, vier Auswahlverfahren, Kombination, Runden mit Enthüllung und Wiederaufnahme, Autorenweg per MCP, Fantasienamen, Rechenschatz, Farbenlabor, Vergaben aus Auswahl, Bildebenen. **Manuell belegt, Einschränkungen und Restarbeiten:** gemeinsam im [M3-Gesamtplan](../2026-12-20_questoria-2-m3/README.md#summary).

## Files touched

`frontend/src/app/` (`features/events/`, `services/data-*.ts`), `backend/src/Authoring/` (`DataPools.php`, `DataFlow.php`, `PoolDraws.php`, `DataValues.php`), `data/_authoring/schemas/v2/`, `docs/decisions/038`–`040`.

## Commits

Teil der M3-Reihe `e41a7c6..e2e201c` auf `master`.

## Deviations from plan

Die lokale Abnahme wurde in der Gesamtabnahme auf questoria.info wiederholt. Tablet und Vorlesen sind ungeprüft.

## Follow-ups

Gemeinsam im [M3-Gesamtplan](../2026-12-20_questoria-2-m3/README.md#follow-ups).
