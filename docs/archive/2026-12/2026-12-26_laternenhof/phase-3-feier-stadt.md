# 3 – Feiern, bauen und sammeln

## Kontext

[Vertrag und Abnahme](README.md), [Angular](../../../conventions/angular.md), [Stadt](../../../decisions/053-gemalte-stadt-auf-2d-canvas.md), [Beispiel](../../../../data/_authoring/examples/laternenhof/README.md). Frontendpfade ab `frontend/src/app/`. Die Beschreibung der Bilderfolge dient auch als zugänglicher Name. Die bisherige Ergebnisansicht zeigt Beute als Text. Im geprüften Release fehlen die Aufnahmen der Gebäude und der Belohnungspakete. Beide Kartenprompts verlangen ausdrücklich ein leeres Band.

## Arbeit und Abnahme

- [x] In `services/reward.rules.ts` bei `credit` die tatsächlich gebuchten Beträge nach der Lagergrenze erfassen, über `models/world-actions.types.ts` und die bestehende Effektübergabe in `features/episode/episode.ts` an `features/result/result.ts` geben. Icons über Ressourcenkennung auflösen. Große Zahlen neben Garn, Glas und Knöpfen zeigen. Überlauf separat kenntlich machen. Kosten, Ausbeute und Lagerbestand nicht verwechseln. Keine Auswertung übersetzter Texte. Erstabschluss, Wiederholung, Stadtbonus und volles Lager berücksichtigen.
- [x] Pro Mission zum Ausgang passende deutsche Erfolgsaufnahme für Erstabschluss und Wiederholung einsetzen, etwa „Geschafft! Jetzt leuchtet die Treppe. Mit den Knöpfen kannst du die Laterne flicken.“ Keine festen Gewinnmengen ansagen, die von Funden oder Lagerplatz abhängen. Über `rewardRecording` auch bei ausbleibendem Zugang Erfolg hörbar machen. In `ui/picture-sequence/` für Feiern die separate Szenenansage abschalten, den zugänglichen Namen erhalten. Die Entdeckung der Katze behält ihre eigene Erzählung.
- [x] In `features/result/` kurzes Konfetti und echten Figurenjubel einmal je Ergebnis zeigen, bei reduzierter Bewegung nur das Schlussbild. Jubelton und Erfolgsstimme zeitlich abstimmen. Tonprobe vor dem Einbau vorlegen. Stummschaltung, erneutes Anhören, Überspringen und Wechsel der Ansicht müssen funktionieren. Weder Kartenenthüllung noch Audio lösen eine zweite Buchung aus.
- [x] Für alle 15 Gebäudetypen eine verständliche Erklärung aufnehmen. Beispiele sind Garn aus der Spinnerei und mehr Platz im Hofhaus. In `features/base/{build-shelf,city-note,building-list}/` aus den aktuellen Stufendaten Nutzen, Menge und gegebenenfalls Zeitraum vor Bau und Ausbau zeigen, mit Bild und Zahl. In `city-note.views.ts` bestehende Beschreibung und Ton übernehmen. Baukosten getrennt anzeigen. Die Stadtansicht erklärt auch Zugang zum Atelier, Wahrzeichen und ausbleibende Produktion ohne Straße. Im Hörmodus beim Öffnen abspielen, Lautsprechertaste zum Wiederholen anbieten. Beim Wechsel die alte Stimme stoppen.
- [x] Abwechslungsreichen nahtlosen Baugrund mit Pflasterinseln, Gras, Moos und kleinen Blüten sowie eine passende Wegtextur erzeugen. Über `features/base/city/city-ground.ts` bei verschiedenen Zoomstufen mit freien und bebauten Feldern ansehen. Bauraster und gesperrte Flächen bleiben erkennbar.
- [x] Laternenspatz und Turmlaterne als randfüllende Hochformatbilder ohne Band, Schriftfeld oder leere Tafel neu erzeugen. Vorhandene Kartenkennungen und Vergabe erhalten. Im Album und bei der Vergabe ansehen.
- [x] Unter `data/_authoring/` die Vorgaben in `LLM_WORLD_BUILDER_PROMPT.md`, `ASSET_REQUIREMENTS.md`, zugehörigen Bildvorlagen, `JSON_SCHEMA_REFERENCE.md`, `examples/laternenhof/README.md`, `laternenhof.json` und `medien.json` verankern. Widersprechende Beispiele korrigieren. Für neue Welten gelten je nach Mechanik die folgenden Anforderungen.
  - Für Galaxie, Welt- und Gebietsansicht hier keine Regeln schreiben: Sie kommen mit [Phase 10](phase-10-regeln-abschluss.md) aus [ADR-057](../../../decisions/057-drei-ebenen-galaxie-kapitel-pfad.md).
  - Figuren stellen sich durch Handlung, Wunsch und Beziehung vor. Verständliche Sprache, Bilder und vorgespielte Aufgaben ermöglichen Spielen vor dem Lesen. Auf den Aufbau folgt eine sichtbare Auflösung.
  - Pro Level gehören Bewegung, Hintergrund, bewohnte Architektur und jede interaktive Oberfläche auf die Medienliste. Ersatzgrafiken sind für Fehlerfälle vorgesehen. Neue Kletterwelten trennen Laufabschnitte und Fragen durch einen natürlichen Übergang. Alte Torfelder nur als Bestandsformat dokumentieren.
  - Ein Sieg zeigt tatsächliche Gewinne mit Icon und Menge, eine passende Aufnahme und kurze Feier. Gebäude erklären Nutzen und Kosten getrennt. Sammelkarten sind fertige Bilder mit lesbarem Text oder durchgehenden Motiven ohne leere Bänder.
- [x] Entwurf, Beispiel und Regeln abgleichen. Frontend bauen und projektübliche Prüfungen ausführen. Im Browser den gesamten Weg einschließlich Stadt auf schmalem und breitem Bildschirm prüfen. Vollvalidierung und Vorschau dokumentieren. Freigabestand, ausstehende Medien und offene Einschränkungen in der Übergabe festhalten. Nicht archivieren; der Plan läuft mit Phase 4 weiter und wird in Phase 10 abgeschlossen.

## Report-Back

Stand 26.12.2026. Frontend und Autorenregeln sind auf `master`, die private Welt steht als Entwurf in Revision 5. **Nicht aktiviert, nicht ausgeliefert.**

**Geliefert**

- Das Ergebnis zeigt die wirklich eingelagerten Rohstoffe mit Bild und Zahl, nicht Eingelagertes getrennt, dazu den Stadtbonus. Konfetti und Figurenjubel laufen einmal je Ergebnis, die Erfolgsstimme setzt nach dem Jubel ein.
- Jubelton: Sascha hat die Probe „Glockenspiel mit Funkeln“ gewählt. Er hängt an allen drei Jubelfolgen, gekürzt auf 1,48 s.
- Alle 15 Gebäude haben Beschreibung und Aufnahme. Vor Bau und Ausbau steht der Nutzen getrennt von den Kosten. Mengen in Werkstätten rechnen den Freudebonus mit und entsprechen dem Bestellknopf.
- Neuer Baugrund und Weg, beide Sammelkarten randlos neu erzeugt, Kennungen und Vergabe unverändert.
- Regeln für künftige Welten unter `data/_authoring/`. Galaxie, Welt- und Gebietsansicht bleiben Phase 10.

**Geprüft**

- `tools/check.ps1` grün (PHP-Syntax, Stil, Angular-Lint, Build). Vollvalidierung der Revision 5 ohne Blocker und Warnungen, Mindest-Engine 2.
- Im Browser lokal gegen eine API-Attrappe, breit und schmal: Sieg mit Kartenvergabe, Wiederholung bei vollem Lager, Stadt mit Erklärungen in mehreren Zoomstufen, Album. Neuladen bucht nicht doppelt.
- Vorschau für Revision 5 angelegt, aber nicht angesehen: Sie verlangt eine Anmeldung, und der Server läuft bis zur Auslieferung mit dem alten Code.

**Offen**

- Am Server und auf einem echten Touchgerät ungeprüft. Die 21 neuen Sprachaufnahmen hat noch niemand angehört.
- Weit herausgezoomt ist die Wiederholung der Pflasterinseln im Baugrund als Muster zu erkennen.
- Keine neuen Medien ausstehend. Die sechs Kachelbilder aus Phase 2 bleiben in der privaten Übergabe, der Motivvergleich der neun abweichenden Bestandsbilder ist nach [Phase 10](phase-10-regeln-abschluss.md) verschoben ([Befunde](FINDINGS.md)).
