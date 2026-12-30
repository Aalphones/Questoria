# Phase 9 · Beispiel, Toolkit und lokale Abnahme

## Kontext

[Kontrakt und finale Abnahmekriterien](README.md) · `tools/m3/{run.sh,build.php,lib.php}` als Muster, T/examples/m3/, T/schemas/v2/referenzmissionen.json, T/README.md, T/LLM_WORLD_BUILDER_PROMPT.md, T/JSON_SCHEMA_REFERENCE.md, `docs/conventions/testing.md` (keine automatisierten Tests, Probeskripte sind erlaubt).

## Umsetzung

- [ ] Lernwelt als `adventure` mit drei Hauptmissionen, Boss am Ende und Truhe bauen. Für neue Releases der Lernwelt und der M3-Beispiele `base_id`, Basis mit `city` und genau ein legendäres Gebäude mit Kapitelstufen ergänzen. `ProgressionValidator::release` über die Veröffentlichung in der Wegwerf-Datenbank prüfen und den vollständigen M3-Lauf wiederholen.

- [x] `T/examples/lernen/` mit einer kleinen Welt aus eigenen Figuren: eine Mathemission (Addition bis 20, Auswahl und Zahlenstrahl), eine Deutschmission (Anfangslaut mit Bild und Aufnahme) und eine reine Spielmission ohne Lernaufgabe. Jeder Lernpool hat mindestens 20 Standardaufgaben mit Lernziel, die Rechenaufgaben mit `check`. Dazu zwei persönliche Sätze als Eingabe für `save_task_set`, einer davon mit wartenden Medien.
- [ ] `tools/lernen/run.sh` baut die Welt in der Wegwerf-Datenbank, meldet Ergebnisse zweier Konten, liest die Auswertung, speichert Sätze, spielt Ablehnungen, Rückkehr zur alten Version und Folgerelease durch. Fortschritt je Schritt als `[n/m]`.
- [x] Toolkit: Abschnitt „Lernaufgaben anlegen“ in T/README.md mit dem Weg Lernziel, Pool, Mission, persönlicher Satz. Im Weltbauprompt festhalten, dass Lernaufgaben aus Pools gezogen werden, sonst sind sie nicht anpassbar, und dass reine Spielmissionen dazugehören dürfen.
- [x] `lerninhalte-hessen-klasse-1.md` Abschnitt 14 ergänzen: Der Katalog lebt in der Datenbank und wächst über `save_learning_objective`, die Datei ist der Startbestand. `docs/glossary.md`: Aufgabensatz, Lernprotokoll, Weltmedium.
- [ ] Vollständiger Browserlauf lokal gegen die finalen Kriterien, die ohne Server prüfbar sind, mit Tastatur, Tabletgröße, reduzierter Bewegung und beiden Vorlesemodi.

## Abnahmekriterien

- [ ] Das Skript läuft fehlerfrei, jede Ablehnung nennt Pfad und Abhilfe.
- [ ] Alle lokal prüfbaren finalen Kriterien sind im Report-Back einzeln belegt, offene benannt.
- [ ] `tools/m3/run.sh` besteht weiter. Lint und Build sind grün.

## Report-Back

Lernwald-Snapshot enthält alle drei Hauptmissionen und Boss mit Truhe, je 20 Standardaufgaben aus drei Pools, eine persönliche Rechenversion, eine persönliche Lautversion mit Job-Platzhaltern sowie Basis, Stadt und Kapitel-Wahrzeichen. Tatsächlicher `DraftGraph::check(full=true)` besteht mit zwei `limited_coverage`-Hinweisen. JSON-Schema und PHP `TaskPools::validate` akzeptieren alle drei Standardpools und beide persönlichen Aufgabenformen (Medien-Platzhalter vorbereitet); fehlerhafte Lösung ausdrücklich abgelehnt. SQL-Probe auf isoliertem SQLite für Herkunftsauflösung und Profiltrennung. Der vollständige alte M3-MySQL-Veröffentlichungslauf, neue Medien, reales OAuth und manueller Browserlauf werden nicht als geprüft markiert; keine Prod-Änderung.
