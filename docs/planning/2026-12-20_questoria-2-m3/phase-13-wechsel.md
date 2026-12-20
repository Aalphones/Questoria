# Phase 13 · Weltwechsel und Freischaltungen

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · ADR-020, A/{app.routes,routing/world-config.resolver}.ts, A/services/{content.service,progress.rules,progress.service,savegame.service}.ts, A/features/{timeline,map,episode}/. openWorld hält laufende Missionen auf dem bisherigen Release. keepsProgressIds schützt vorhandene Kartenbezüge. visit aktualisiert heute beim Einstieg die Bindung.

## Umsetzung

- [ ] In A/services/progression.rules.ts evaluateRequirement und deriveUnlocks implementieren. Beim Einstieg und nach erfolgreichen Aktionen alle neu erfüllten Zugänge mit derselben Änderung sichern. HQ ist das Basislevel. Erreichte Gebiete und Missionen bleiben offen. V1 behält seine bestehenden Kachelregeln. In v2 verbinden Karte und Etappenansicht die dauerhaften Zugänge mit sichtbaren Hinweisen auf genau die fehlende Mission oder Gebäudestufe.
- [ ] Im Resolver nach Laden des Weltkontexts den Zugriff auf Gebiet, Mission und Basis prüfen, bevor visit Position oder Release verändert. Direkte URL auf gesperrtes Ziel führt auf erreichbare Karte mit Begründung. Vorschau mit eigenem Fortschritt. V2 ohne Lernstufen direkt zum Einstieg, optionales Stufenangebot bestehender Welten bewahren. Bereits erledigte Missionen sichtbar wiederholbar halten.
- [ ] keepsProgressIds um stabile Ressourcen, Rezepte, Plan- und Gebäudezuordnung, bestehende Stufen, Raster, Kosten bereits gebauter Stufen, Kapazität und Pflichtziele erweitern. Alte Raten vor Wechsel abrechnen. Kein Wechsel bei offenem Lauf, ausstehendem Journal oder unvereinbarer Struktur. Neue Bindung erst nach gesicherter Migration übernehmen. Alte Missionen in v2 über konfigurierte Ersatzausstattung genau einmal überführen. Fehlt der Zugriff auf den alten Stand, Wechsel anhalten, Sicherung behalten und zur Galaxie zurückführen.
- [ ] Bei Rücknahme eines Releases dieselben Kompatibilitätsregeln anwenden. Keine v3-Daten in ein altes Format zurückschreiben. Ablauf, Meldungen und Grenzen in T/README.md und docs/code-map.md festhalten.

## Abnahmekriterien

- [ ] Nur Story oder nur HQ öffnet das zweite Gebiet nicht. Beide zusammen öffnen Karte und Direktlink. Alte Missionen und die Basis bleiben nach Wechsel erreichbar.
- [ ] Ein laufender Versuch bleibt auf dem alten Release. Nach Ende gilt die neue Rate erst ab Wechsel. Rücknahme, fehlendes Recht und eine inkompatible Änderung löschen keinen Stand.

## Report-Back
