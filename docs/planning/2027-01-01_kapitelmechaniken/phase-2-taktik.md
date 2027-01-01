# 2 · Taktische Entscheidung und Fortschritt

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [M03–18](kapitel.md). `squad-battle/squad.ts` startet Züge zeitgesteuert. Auch ohne Automatik bestimmt `autoBattleMove` den Grundangriff und wählt bei vorgemerktem Spezial selbst. `squad.rules.ts:play` prüft Aktion und Ziel, `readySpecial` prüft die Ladung separat. `replay` spielt über `play` nach. `SquadRules.php`, `backend/src/Validators/SavegameValidator.php`, `isRoster`, `isSquadConfig` und `prepare` begrenzen auf vier verschiedene Plätze trotz zwölf Katalogoptionen.

## Messung am Bestand

Direktrechnung mit den TypeScript-Funktionen `startBattle`, `autoBattleMove` und `play` auf dem Stand der Übersicht, beide Startfiguren, Synergie 10, keine Verstärkung. Jeweils Stand vor der Mission, kein optionaler Bonus, eine Welle. Die beiden Werte stehen für Grundangriffe ohne vorgemerkte Spezialaktion und für Vollautomatik. Die erste Spalte mit Runden nutzt den gültigen gekürzten Vierplatzkatalog. Für die Projektion mit sechs Plätzen wurden die Kampffunktionen separat mit Konzeptwerten aufgerufen. Diesen Katalog lehnt der aktuelle Validator ab.

| Mission | Stufe / Rang | Zahl angelegter Plätze laut Konzept | Gegner-LP | Runden heute | Projektion | Ziel |
|---|---|---|---|---|---|---|
| 03 | 1 / 1 | 1 | 180 | 5 / 5 | 5 / 5 | 4–8 |
| 05 | 4 / 1 | 3 | 240 | 5 / 5 | 5 / 5 | 7–12 |
| 10 | 9 / 2 | 5 | 260 | 4 / 4 | 4 / 4 | 4–8 |
| 18 | 17 / 3 | 6 | 340 | 4 / 4 | 4 / 4 | 7–12 |

Mit der vorgeschlagenen Vorwelle aus zwei Einheiten zu je 70 LP erreicht M05 rechnerisch 8 / 10 Runden. M18 erreicht bei 830 LP isoliert 8 / 9. Das ist eine Vergleichsgröße. Mehr Lebenspunkte allein verlängern auch passives Spielen. Für den Pilot erhalten Schild, Schwächung und zielgerichtetes Entkräften einen sichtbaren Einsatzzeitpunkt. Die endgültigen Werte folgen der manuellen Taktik.

## Umsetzung

- [ ] [Gemeinsame Kerne und MCP-Vertrag](kerne-und-mcp.md) anwenden. Für Story und Training dieselben Kader-, Zug- und Vorschaufunktionen verwenden. Team, Aktionen, Wellen und Darstellung als MCP-Daten anbieten.

- [ ] Alle fünf Grenzen auf sechs verschiedene Plätze anheben, zwölf Optionen insgesamt erhalten. Auswahl aus dem jeweiligen Katalog prüfen, Aus- und Umrüsten mit Rückgabe des alten Gegenstands in derselben Buchung. Im Hub sechs Plätze als zwei Reihen mit erreichbaren Detailwerten und Alternativbedienung zu Drag. Bestehende Vierplatzstände unverändert laden.
- [ ] Optionale `squad_battle.config.tactics` mit geordneter `party`, je Figur erlaubten `abilities` und optionaler `once_per_encounter`-Liste. Bekannte eindeutige freigeschaltete Mitglieder, Größe bis Teamlimit, freie Grundattacke immer enthalten. Prolog bis M05 stufenweise Einführung durch Begegnungslisten, danach alle vier Aktionen. Trainingsbegegnungen gesondert kennzeichnen, freie Auswahl aus eigenem Kader, keine Pflichtvergütung. Der Storyeinsatz verändert nie das gespeicherte Wunschteam. `HeroRpgRules`, `services/catalog.rules.ts`, Hubvorschau, `squad.ts`, `world-actions.ts` und Wiederholung verwenden dieselbe Auswahl.
- [ ] In `squad.rules.ts` eine gemeinsame Funktion `legalMoves` für Anzeige, KI, Ausführung und Nachspielen. Bei aktivem Profil wartet der Heldenzug ohne Timer auf Fähigkeit und Ziel. Basisschlag lädt wie bisher 50, Spezial ab 100, leert Ladung, beachtet Abklingzeit, Vorderreihe, Provokation, Gruppenziele und Verbrauch über Wellen hinweg. Vorschau zeigt tatsächlichen Schaden, Schild und Dauer. Unzulässiger Zug ändert nichts. Gegner und optionale automatische Hilfe verwenden dieselben legalen Züge. Im Bestandsmodus bisherige Semantik erhalten.
- [ ] Statuswerte im Autorenwerkzeug erklären. Schwächung multipliziert Schaden mit 0,7, Entblößung mit 1,3. Vergiftung und Regeneration nutzen je 8 Prozent der maximalen LP, aufgerundet. `power` gibt dort keine frei skalierbaren Prozente an. Reinigung entfernt negative Zustände. Objektwahl, Befreiung und gezielte Zerstörung in eigenen Interaktionen lösen. Einmal pro Begegnung gilt nur bei eindeutig gleicher Verwandlungsdauer. Kein Countdown oder Serienzeitreset aus Abklingzeiten ableiten.
- [ ] `squad.ts`, `squad.html`, `squad-controls.scss`, `squad-arena.scss` um aktive Figur, Aktionsleiste, Zielkontur, Rücknahme und Vorschau erweitern. Eingabe während der Trefferreaktion sperren. `readSession`, `replay`, `services/world-actions.ts` beim Speichern an dieselbe Begegnung und Kaderrevision binden. Kampfergebnis nur bei nachgespieltem Sieg übernehmen. Bei Konflikt neu laden und letzten bestätigten Stand anbieten. Niederlage und lokaler Neustart verbrauchen keine Materialien.
- [ ] `MissionRewards.php`, `MissionYield.php`, `services/reward.rules.ts` und `prepare` nutzen. Je Held eigene Trainings- und Rangressource, Kosten jeweils zwei, damit einseitiges Ausgeben den Partner nicht blockiert. Pro Held vier Trainingsmarken in M03, je zwei in M04–14 und M16–18, weitere zwei für die ausgelassene Stufe 15 schon in M14. Je zwei Rangmarken in M05 und M10. M01 zeigt Vorrat ohne zusätzliche ausgebbare Marken. Nur Erstabschluss. M02 gibt beide Waffen, M03 Schutz, M04 Mobilität, M05 Fokus, M06 und M07 je einmal Taktik, M11 und M12 je einmal Reserve. M08 und M09 nutzen vorhandenes Training. Kein siebter Platz. Die vier zusätzlichen Marken in M14 getrennt als Vorschuss für Stufe 15 ausweisen. Die vorgeschlagenen vier Marken pro Teamstufe werden so auch bei übersprungener M15 verfügbar.
- [ ] Schema und Beispielkatalog für beide Modi dokumentieren. M03, M05, M10 und M18 mit den obigen Eingangswerten und zwei unterschiedlichen Entscheidungen nachspielen. Für M05 die Vorwelle nur bei inhaltlicher Bestätigung verwenden. Bei einer Welle zunächst höhere Haltbarkeit mit Schildphasen abstimmen. M18 mit und ohne Zustandsreinigung vergleichen. Keine zusätzlichen erfundenen Gegner.

## Abnahmekriterien

- Die beiden Varianten aus [Phase 2 der MCP-Abnahme](kerne-und-mcp.md#abnahme-je-station) verwenden dieselbe Kernfunktion. Die zweite Variante lässt sich ausschließlich über die dokumentierten Daten verändern und in der Vorschau prüfen.

- Der Pflichtweg trägt insgesamt 68 Trainings- und acht Rangmarken sowie zwölf Ausrüstungsgegenstände. Beide Figuren erreichen nach M18 Stufe 18 und Rang 3. Wiederholung, Training und verlorener Speicherdialog vervielfachen nichts. Ausrüstungsboni in der Reihenfolge LP, Angriff, Tempo, Schild sind 50/7/2/10 und 30/12/3/5.
- Zwei sinnvolle Siegwege innerhalb der Zielkorridore für Normal- und Bosskämpfe, keine endlose Schwächung. Bei unterbrochener Zielwahl kehrt der Spieler zum selben Zug zurück. Eine gesperrte Figur oder ungeladene Spezialaktion wird auch beim Nachspielen abgewiesen.

## Report-Back
