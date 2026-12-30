# Integration der Welttypen und Micro Rally am 30.12.2026

Geprüft wurden die Übergänge zwischen Autorenwerkzeugen, Spielregeln, Navigation und Spielstand im Paket `fd893fe..187d160` mit den nachfolgenden Anpassungen auf `master`. Der Bericht betrifft diese Schnittstellen. Einzelabnahmen aller neuen Eventtypen stehen aus.

## Behobene Befunde

| Priorität | Beobachtung und Korrektur | Fundstelle |
|---|---|---|
| Hoch | Eine automatisch vergebene Rohstoff-ID mit führender Ziffer scheiterte beim Erstellen der RPG-Welt. Die Prüfung von Ressourcen und Gegenständen akzeptiert diese IDs auch beim Ausrüsten und Speichern. Lokale Helden-IDs bleiben eingeschränkt. | `data/_authoring/schemas/v2/content.schema.json:17298`, `frontend/src/app/features/events/squad-battle/squad.rules.ts`, `backend/src/Validators/SavegameValidator.php:190` |
| Hoch | Das Beispiel Laternenhof verwendete dieselben zwei Aliase für Missionen und Truhenprämien. Eigene Aliase für die Pakete ermöglichen den Import als zusammenhängenden Auftrag. | `data/_authoring/examples/laternenhof/laternenhof.json:1046` |
| Mittel | Der Helden-Hub bot Kämpfe trotz fehlender Stadtvoraussetzungen an. Der Hub zeigt jetzt die fehlende Voraussetzung. Gesperrte Direktlinks führen zurück zum Hub. | `frontend/src/app/features/hero-rpg/hero-rpg.ts:62`, `frontend/src/app/routing/world-config.resolver.ts:240` |
| Mittel | Beim erneuten Rennen blieb die Auswertung der alten Partie sichtbar. Die Einzelspielseite steuert jetzt den Neustart. Die Starttaste löst pro Tastendruck nur eine Aktion aus. | `frontend/src/app/features/events/micro-rally/micro-rally.ts:153`, `frontend/src/app/features/single-game/single-game.html:34` |
| Mittel | Einzelspiele zeigten Hinweise zu zurückgestellten Versionswechseln nicht an. Die Spielseite gibt sie jetzt aus. | `frontend/src/app/features/single-game/single-game.html` |
| Niedrig | Projekt- und Bildvorgaben verlangten für alle Welten einen Kapitelpfad. Sie unterscheiden jetzt Abenteuer, Helden-Hub und direkte Partien. | `AGENTS.md:108`, `data/_authoring/README.md:79` |

## Prüfergebnisse

- Die Projektprüfung mit PHP-Syntax, PHP-Stil, Angular-Lint und Produktionsbuild bestand. Die zusätzliche TypeScript-Prüfung mit `--noUnusedLocals --noUnusedParameters` meldete unter anderem Felder für Angular-Effekte. Sie gehört nicht zur regulären Prüfkette.
- Signalhafen, Wolkengarten und Laternenhof bestanden die lokalen Auftrags- und Graphprüfungen. Die ersten beiden meldeten planmäßige Wartezeiten im Stadtaufbau.
- Waldabenteuer, Rallygarten und Kartendorf bestanden Schema-, Graph- und Freigabeprüfung. Die Spielregeln erkannten die von ContentReader gelieferten Welttypen und Basen.
- Die Beispielstrecke ließ sich mit allen vier Fahrzeugen per Computersteuerung abschließen. Die Rennlogik konnte Zwischenstände im Abstand von 60 Schritten und den Zielstand wieder einlesen. Das Kartenduell endete nach vier simulierten Spielerzügen. Die Heldenlogik akzeptierte das Anlegen eines Gegenstands mit führender Ziffer.

## Empfehlungen für weitere Pakete

1. Beispiele über `DraftBatch` mit automatisch vergebenen IDs prüfen. Fertige Definitionen mit lesbaren IDs allein zeigen Fehler bei der Aliasauflösung nicht.
2. Zu jeder neuen Einstiegsroute Rückwege, gesperrte Direktlinks und den Wechsel zwischen zwei Releases abdecken. Alte Welten ohne Typangabe einbeziehen.
3. Vor der Live-Abnahme im Browser mit einem bestehenden Profil eine Partie speichern, neu laden und wiederholen. Die Starttaste am Controller beim Fortsetzen gedrückt halten. Einen gesperrten RPG-Kampf vor und nach dem erforderlichen Stadtausbau öffnen.
4. Die Worker-Migration und den Statusabruf in einer lokalen Datenbank mit laufendem Worker prüfen. Die lokalen Regelproben decken die Datenbank, echte Medien und den laufenden Worker nicht ab.
