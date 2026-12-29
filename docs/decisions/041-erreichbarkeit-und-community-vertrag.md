# ADR-041 · Erreichbarkeit von Basiswelten und Community-Vertrag

Angenommen am 22.12.2026 für M3. Ergänzt [ADR-030](030-release-schnitt.md), [ADR-035](035-missionsergebnis-und-vergabe.md) und [ADR-039](039-durchrechnung-und-vergabestellen.md). Der Plan nannte die Nummer 038, die schon vergeben war.

## Bedingungen

`progression.areas` und `progression.missions` nennen jedes Gebiet und jede Mission der Welt genau einmal mit genau einer Bedingung. Erlaubt sind `true`, `mission_completed`, `base_level_at_least`, `building_level_at_least`, `blueprint_owned` und deren Verknüpfung mit `all` oder `any`. Abgelöste Ziele dürfen nicht vorkommen. Ein fehlender Eintrag ist ein Blocker (`missing_condition`), kein stilles „offen“. Nur diese Bedingungen gehen an den Browser. `required_path` und `transitions` sind Prüfdaten und bleiben im Release privat (`ContentReader::economy`).

## Erreichbarkeit in zwei Stufen

`ProgressionValidator` prüft beim `validate_draft` jeder Welt mit `base_id`.

1. **Fixpunkt ohne Mengen.** Vom leeren Stand aus wird alles markiert, was sich irgendwann erreichen lässt: Gebiete, Missionen, Baupläne, Gebäudestufen und Ressourcen mit wiederholbarer Quelle. Bleibt ein Pflichteintrag oder eine Stufe der Zentrale unmarkiert, nennt der Blocker die Kette bis zum Grund (`unreachable_*`) oder den Kreis (`prerequisite_cycle`). Der Pfad zeigt dann auf die Bedingung im Kreis und der Hinweis auf eine konkrete Abhilfe. Ein zweiter Fixpunkt beachtet zusätzlich die Freischaltreihenfolge der Karten. Sperrt nur diese, meldet `map_order_blocks` die Mission, deren Bedingung den Kartenvorgänger nicht verlangt. Nicht erreichbare Stufen optionaler Gebäude sind Warnungen.
2. **Nachweis mit Mengen.** `required_path` spielt die Schritte `mission` mit `count`, `build` mit Gebäude, Instanz und Position, `upgrade`, `wait_ms` und `collect` von der Startausstattung aus durch. Gerechnet wird wie in `economy.rules.ts`, `production.rules.ts` und `reward.rules.ts`: Lager mit Kappung, Produktion mit Restzeit, Rezeptwechsel beim Ausbau, Raster, Belegung und Höchstzahl. Gezählt werden nur garantierte Beträge, also Erst- und Wiederholungspakete und feste `reward_id`-Schritte. Auswahl und Ziehung zählen nie. Vor jeder Ausgabe muss es für den Rohstoff eine jetzt zugängliche wiederholbare Quelle geben, sonst blockiert `no_repeatable_source`. Danach zählen der Bestand (`insufficient_funds`), das Lager (`exceeds_capacity`, `invalid_storage`) und Überläufe über 2^53 − 1 (`overflow`). Der Nachweis muss alle Gebiete und Missionen erreichen und die Zentrale voll ausbauen (`incomplete_path`). Wartezeiten melden `path_wait` mit Gesamtdauer und `idle_wait`, wenn ein Lager vor Ende einer Wartezeit voll ist.

Kosten über dem größtmöglichen Lager und Startbestände über dem Startlager blockieren schon vor dem Nachweis. Der Nachweis ist ein Beleg dafür, dass ein Weg existiert. Er ist keine Vorgabe für Spieler.

Dieselben Zahlen laufen in PHP und im Browser. Eine Regeländerung in den drei Browserregeln braucht die gleiche Änderung im Validator.

## Migration von Altwelten

`apply_changes` kennt `upgrade_world`. Die Operation ändert an einer bestehenden Welt nur `schema_version`, `base_id`, `progression_id` und seit [ADR-049](049-rahmen-und-weltkleid.md) `look` und den Bildstil `art_style`, die Version steigt nur, und sie gilt höchstens einmal je Batch unter der normalen Revisionssperre. Welt-, Gebiets- und Missions-IDs bleiben. Das Beispiel steht in `data/_authoring/schemas/v2/migration.json`.

Profile, die eine alte Mission schon abgeschlossen haben, bekommen ihren Erstbonus nie mehr ([ADR-035](035-missionsergebnis-und-vergabe.md)). Deshalb braucht jede Mission aus einem Ausgangsrelease ohne Basis einen Eintrag in `progression.transitions` mit einmaliger Ersatzausstattung (`missing_transition`, notfalls mit leerer `reward_ids`). Der Übergang muss mindestens die Baupläne des Erstbonus vergeben (`transition_incomplete`), denn Pläne öffnen Wege. Die Vollprüfung spielt den Nachweis zusätzlich für ein Altprofil, in dem alle Übergangsmissionen erledigt sind und ihre Übergänge zu Beginn gutgeschrieben werden.

## Community-Vertrag

Neue Community-Releases brauchen Version 2, Basis, Fortschritt und einen bestandenen Nachweis (`missing_base_contract`). Private Welten ohne Basis und ohne Lerninhalt bleiben erlaubt. `CommunityGate` prüft das tatsächliche Paket unter der Weltsperre an jeder Stelle, an der ein Release für die Community zugänglich wird: beim Umschalten der Sichtbarkeit, beim Veröffentlichen und beim Rückruf. `submit_for_review` allein ist keine Prüfstelle, weil die Sichtbarkeit sich danach noch ändern kann. Das gilt auch für v1-Pakete.

`world_releases.community_approved_at` belegt, dass ein Release schon für die Community aktiv war. Solche Releases bleiben ohne Vertrag auslieferbar und per Rückruf wieder aktivierbar. Ein Rückruf auf einen Release ohne diesen Beleg braucht den Vertrag. Die Migration belegt bestehende Community-Welten nur mit ihrem heute aktiven Release.

## Prüfbericht

`validate_draft` nennt neben Blockern, Warnungen und Revision die Mindestversion der Engine, Inhalts-Hashes der Medien, die Prüfschritte mit Status (schema, references, progression, required_path, media) und einen Vorschauverweis auf genau die geprüfte Revision. Jede Änderung am Entwurf entwertet offene Einreichungen, und ein Vorschaubericht meldet `stale`, sobald der Entwurf weitergeht.

## Grenzen

- Der Nachweis prüft einen Weg, nicht alle. Ob jeder andere Weg ebenso ans Ziel führt, etwa wenn optionale Gebäude das Raster füllen, prüft er nicht. Ausgegebene Rohstoffe kommen über die geforderten wiederholbaren Quellen zurück.
- Teilmengen alter Abschlüsse (nur einige Altmissionen gespielt) sichert nur die Bauplanregel der Übergänge ab, nicht jede Mengenfolge.
- Ältere Releases einer Community-Welt, die vor dieser Entscheidung nicht mehr aktiv waren, lassen sich ohne Basis nicht zurückrufen.
- Die Anwendung der Übergänge im Spielstand gehört zum Browser und folgt mit dem Basisbildschirm.
