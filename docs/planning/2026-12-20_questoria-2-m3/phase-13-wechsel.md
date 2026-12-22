# Phase 13 · Weltwechsel und Freischaltungen

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · ADR-020, A/{app.routes,routing/world-config.resolver}.ts, A/services/{content.service,progress.rules,progress.service,savegame.service}.ts, A/features/{timeline,map,episode}/. openWorld hält laufende Missionen auf dem bisherigen Release. keepsProgressIds schützt vorhandene Kartenbezüge. visit aktualisiert heute beim Einstieg die Bindung.

## Umsetzung

- [x] In A/services/progression.rules.ts evaluateRequirement und deriveUnlocks implementieren. Beim Einstieg und nach erfolgreichen Aktionen alle neu erfüllten Zugänge mit derselben Änderung sichern. HQ ist das Basislevel. Erreichte Gebiete und Missionen bleiben offen. V1 behält seine bestehenden Kachelregeln. In v2 verbinden Karte und Etappenansicht die dauerhaften Zugänge mit sichtbaren Hinweisen auf genau die fehlende Mission oder Gebäudestufe.
- [x] Im Resolver nach Laden des Weltkontexts den Zugriff auf Gebiet, Mission und Basis prüfen, bevor visit Position oder Release verändert. Direkte URL auf gesperrtes Ziel führt auf erreichbare Karte mit Begründung. Vorschau mit eigenem Fortschritt. V2 ohne Lernstufen direkt zum Einstieg, optionales Stufenangebot bestehender Welten bewahren. Bereits erledigte Missionen sichtbar wiederholbar halten.
- [x] keepsProgressIds um stabile Ressourcen, Rezepte, Plan- und Gebäudezuordnung, bestehende Stufen, Raster, Kosten bereits gebauter Stufen, Kapazität und Pflichtziele erweitern. Alte Raten vor Wechsel abrechnen. Kein Wechsel bei offenem Lauf, ausstehendem Journal oder unvereinbarer Struktur. Neue Bindung erst nach gesicherter Migration übernehmen. Alte Missionen in v2 über konfigurierte Ersatzausstattung genau einmal überführen. Fehlt der Zugriff auf den alten Stand, Wechsel anhalten, Sicherung behalten und zur Galaxie zurückführen.
- [x] Bei Rücknahme eines Releases dieselben Kompatibilitätsregeln anwenden. Keine v3-Daten in ein altes Format zurückschreiben. Ablauf, Meldungen und Grenzen in T/README.md und docs/code-map.md festhalten.

## Abnahmekriterien

- [x] Nur Story oder nur HQ öffnet das zweite Gebiet nicht. Beide zusammen öffnen Karte und Direktlink. Alte Missionen und die Basis bleiben nach Wechsel erreichbar.
- [x] Ein laufender Versuch bleibt auf dem alten Release. Nach Ende gilt die neue Rate erst ab Wechsel. Rücknahme, fehlendes Recht und eine inkompatible Änderung löschen keinen Stand.

## Report-Back

Lokal abgeschlossen am 22.12.2026, ohne Deploy und ohne Push.

**Umsetzung.** `progression.rules.ts` wertet Gebiete und Missionen aus: Ein Gebiet öffnet seine Bedingung, eine Mission ihr Gebiet, ihr Kartenvorgänger (Kette wie `StoryCanon::order`) und ihre Bedingung. Die Kartenreihenfolge sperrt damit im Browser genauso wie im Validator. `missionBlocker` und `areaBlocker` nennen die erste fehlende Voraussetzung, `missingText` macht daraus den Satz unter dem Ort. `reduce` sichert nach jedem erfolgreichen Zug die neu erfüllten Zugänge in `unlockedAreas`/`unlockedMissions`, auch beim Einstieg. `catalogRules` liefert dafür `WorldRules.progression`, `ContentReader::economy` projiziert jetzt auch `transitions`. Etappen- und Ortskarte nutzen in Basiswelten diese Zustände (mehrere Orte dürfen offen sein), Altwelten behalten `stageStates`/`nodeStates` und die Kachelregeln. Der Resolver prüft Gebiet und Mission gegen den vorausberechneten Besuch (`previewVisit`, also mit Übergängen und Freischaltungen) und leitet gesperrte Ziele per `RedirectCommand` mit „Noch verschlossen. …“ auf die erreichbare Karte. Erst danach schreibt er den Besuch und wartet auf ihn. Lehnt der Spielstand einen Releasewechsel ab, bleibt der Tab per `keepRelease` auf dem gespeicherten Release. `openWorld` wechselt nicht bei offenem Lauf, offenen Zügen im Journal oder unverträglichem Katalog. `keepsEconomy` prüft gegen den Stand des Profils: Raster, Zentrale und Lager dürfen nur wachsen, gebaute Gebäude behalten Fläche, Plan und für die gebauten Stufen Kosten, Lagerbonus und Rohstoff. Besitz und Pflichtziele abgeschlossener Missionen bleiben. Dieselbe Prüfung läuft in `reduce` beim Zug `visited`, also auch beim Rückruf auf ein älteres Release und beim Nachspielen fremder Züge. Ist das gebundene Release nicht mehr abrufbar (403/404), führt der Resolver mit Hinweis zur Galaxie zurück, ohne den Spielstand anzufassen. Übergänge bucht `visited` einmal je Mission mit der Quittung `[welt, mission, "transition"]`, wenn das Profil die Mission vorher ohne Basis abgeschlossen hat. Eine v2-Welt mit nur einer Lernstufe überspringt die Stufenwahl, Zurück führt dann zur Galaxie.

**Belege** (Nachrechnung der reinen Browserregeln `reduce`, `catalogRules`, `keepsEconomy` und `progression.rules` in Node, Welt mit Gebieten Wald und Hafen, Missionen m1 bis m4, Hafen verlangt m2 und Zentrale Stufe 2; Abschlüsse direkt in den Stand gesetzt, Ausbau, Bau, Besuch und Abrechnung als echte Züge):

| Fall | Ergebnis |
|---|---|
| nur Story (m1, m2, Zentrale 1) | Hafen und Kai gesperrt, „Baue zuerst „Zentrale“ auf Stufe 2 aus.“ |
| nur Zentrale (m1, Zentrale 2) | Hafen und Kai gesperrt, „Schließe zuerst „Bach“ ab.“ |
| beides | `unlockedAreas` wald, hafen, `unlockedMissions` bis m3, Etappen wald done, hafen current, Leuchtturm „Schließe zuerst „Kai“ ab.“ |
| Wechsel auf einen Release, der Hafen erst ab Stufe 3 öffnet | Hafen bleibt offen, m1 und m2 done, Zentrale Stufe 2 erhalten |
| Wechsel mit offenem Lauf | abgewiesen `run` |
| Säge 1 Holz/min ab 0, Wechsel auf 2 Holz/min nach 10 min | beim Wechsel 10 Holz der alten Rate eingelagert, nach weiteren 10 min 20 bereit |
| Rücknahme ohne Säge, kleineres Lager, teurere Säge, Release ohne Basis | abgewiesen `release economy` bzw. `release base`, Stand jeweils unverändert. Ohne gebaute Säge darf das Profil auf die teurere und auf die Fassung ohne Säge wechseln. |
| Altprofil mit m1 aus v1 wechselt auf die Basis | +20 Holz und Sägeplan, m1 erledigt, m2 offen, Quittung gesetzt. Zweiter Besuch bucht nichts. |

Skript und Ausgabe liegen außerhalb des Repos (`probe-phase13.ts`/`.log` im Scratchpad der Station).

**Prüfkette:** `tools/check.ps1` mit PHP-Syntax, PHP-Stil, Angular-Lint und Build lief nach dem letzten Codeedit mit Exit 0.

**Grenzen:** Nicht im Browser gelaufen: Umleitung des Direktlinks samt Hinweistext, Galaxie-Rückweg bei fehlendem Recht (403/404), Überspringen der Stufenwahl, Vorschau mit eigenem Fortschritt (→ Phase 16). Der Basis-Bildschirm entsteht erst in Phase 14, dort die Zugangsprüfung im Resolver ergänzen. Der Effekt `transition_granted` wird noch nirgends angezeigt (→ Phase 14).
