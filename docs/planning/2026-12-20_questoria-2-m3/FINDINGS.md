# Phasenübergreifende Befunde

Format je Eintrag `- [ ] → Phase N: Erkenntnis, Fundstelle und Konsequenz`.

- [x] → Phase 2: `SavegameService.restorePending` und `separate` sichern abweichende Komplettstände unter `questoria.save.conflict.` je Konto, Profil und Welt mit individueller Kennung. Auch nach 409 wird bereits getrennt. Beim Journalumzug diese Einträge und den Puffer `questoria.save.v2.` erst nach erfolgreicher Übernahme entfernen. Die frühere Mengenvereinigung ist entfallen.
- [ ] → Phase 3: `state.run` trägt `runId` und `step`. `mission_completed` in `A/services/world-actions.ts` verlangt genau diesen Schritt und leitet Sterne aus dem Lauf ab. Vergaben dort im selben Zug ergänzen, damit Quittung und Bestand in einem Paket bleiben. Ergebnis erst nach `result.ok` zeigen (`EpisodeScreen.completeRun`).
- [ ] → Phase 4: `building_constructed` prüft bisher nur Kosten, eindeutige Instanz und ein Feld ohne Grundfläche. Neue Züge in `REPEATABLE`, `SUBSTANTIVE` und `subjectOf` einordnen, sonst fehlen Hinweis oder Abhängigkeit im Konflikt. Zeit kommt aus `action.atMs`.
- [ ] → Phase 5: `rulesFor` in `A/services/world-actions.ts` liefert noch leere Regeln und muss synchron bleiben, weil es in der IndexedDB-Transaktion läuft. Regeln des gebundenen Releases vor dem Abgleich laden, `null` nur bei fehlendem Release.
- [ ] → Phase 16: `state.sync.packages` wächst bis zur Größengrenze (rund 5700 Belege), jedes PUT trägt alle. Übertragungsmenge messen und bei Bedarf eine Obergrenze festlegen. Browserlauf gegen PHP mit MySQL und Safari auf dem Tablet nachholen.
- [ ] → Phase 17: Eine Wiederherstellung der Datenbank senkt Revisionen. Offene Züge werden dann überall Konflikte, bestätigte Stände folgen der Sicherung.
- [ ] → Phase 18: `A/services/legacy-save-import.ts` entfernen, sobald keine Tabs aus der Zeit vor dem Journal mehr offen sein können.
