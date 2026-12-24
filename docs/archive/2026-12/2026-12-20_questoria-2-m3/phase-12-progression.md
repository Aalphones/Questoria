# Phase 12 · Story, Erreichbarkeit und Community

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · B/Authoring/{StoryCanon,DraftGraph,DraftValidator,DraftReader,ContributionPolicy,ContributionReview,MergePlan,Releases,ReleaseWorkflow,Sharing}.php, T/schemas/v2/, Masterplan §§ 4, 6 und 8. StoryCanon prüft heute die Autorenbezüge. Sichtbarkeit und Aktivierung sind getrennte Wege.

## Umsetzung

- [x] ADR-038 zur Erreichbarkeit und Bestandsregel anlegen. progression.areas und .missions ordnen IDs genau eine Bedingung zu. Erlaubt sind true für Start, mission_completed(id), base_level_at_least(level), building_level_at_least(id,level), blueprint_owned(id) sowie nichtleere all/any. Je Ausdruck ein Schlüssel. Story-Bogen, world_bible, Gebietsfolge, Missionsverweise, Anschluss und Fakten über StoryCanon::check abgleichen. Nur Spielbedingungen projizieren. Kartenreihenfolge und Nebel dürfen den Pflichtweg nicht zusätzlich sperren.
- [x] In B/Authoring/ProgressionValidator.php zuerst vom Start aus bis zum Fixpunkt erreichbare Missionen, Pläne, Gebäudestufen und garantierte Quellen markieren. any mit erreichbarem Ausgang zulassen. Fehlende IDs und unerreichbare Zyklen mit Pfad melden. Als zweiten Nachweis progression.required_path als geordnete Liste aus Mission mit Wiederholungszahl, build mit Position, upgrade, wait mit Dauer und collect mit Instanz simulieren. Benannte Bauinstanzen im Nachweis, kein Ausführen von Spielercode. Nur garantierte Mindestbeträge, Lager, Restzeiten, Slots und alle Kosten berücksichtigen. Keine Zufallsgewinne, Perfektwertung oder optionalen Ziele voraussetzen.
- [x] Nachweis muss alle Pflichtgebiete, Missionen und HQ-Stufen vom leeren Stand erreichen. Für jeden verbrauchbaren Pflichtrohstoff eine bereits zugängliche wiederholbare Quelle verlangen, bevor er anderweitig ausgegeben werden kann. Platz für Pflichtbau durch passendes Raster und Höchstzahlen nachweisen. Unmögliche Summen, ungültige Lager, Überläufe und unvollständige Nachweise blockieren. Auffällige Wartezeiten mit konkreter Dauer ausgeben. Gleiche dokumentierte Zahlenbeispiele in Browser und Autorenprüfung nachvollziehen.
- [x] Für neue v2-Basiswelten vollständigen Vertrag verlangen. Private Story- und Mechanikentwürfe ohne Basis zulassen. Community beim Wechsel über Sharing::visibility und bei Releases::activate unter Weltsperre aus dem tatsächlichen Paket prüfen, inklusive v1-Paketen aus älteren Reviews. Bereits aktive Altveröffentlichungen weiter ausliefern, echten Rückruf auf früher dort freigegebenen Stand ermöglichen. Dafür bisherigen Veröffentlichungsnachweis prüfen, bei fehlendem Beleg keine neue Freigabe über Rollback. Keine Prüfung allein bei submit_for_review.
- [x] Für Altwelten Migration als MCP-Beispiel über apply_changes auf neuer Revision liefern. Stabile IDs bewahren, Start-HQ samt Ersatzausstattung für bereits abgeschlossene Pflichtmissionen über einmaligen Übergang je alter Mission zuweisen. Erstbelohnungen nicht pauschal wiederholen. Diff und Beitrag vor Übernahme gegen die zusammengesetzte Welt prüfen. validate_draft liefert Fehler, Warnungen, getestete Revision, Engine, Asset-Hashes, Prüfschritte und Vorschauverweis. Veraltete Prüfungen nach Änderung entwerten.

## Abnahmekriterien

- [x] Unbezahlbarer Ausbau trotz nominell vorhandener Quelle, selbst gesperrter Bauplan, fehlender Anschluss und reiner Zyklus blockieren mit konkreter Abhilfe. Eine erreichbare Alternative besteht.
- [x] Alte aktive Veröffentlichung bleibt spielbar. Ein neuer basisloser Community-Release scheitert über beide Zugänge. Eine private Welt ohne Lerninhalt besteht.

## Report-Back

Lokal abgeschlossen am 22.12.2026, ohne Deploy. Regeln in [ADR-041](../../../decisions/041-erreichbarkeit-und-community-vertrag.md).

**Abweichungen:** Das ADR heißt 041, weil 038 schon vergeben war. Die Migration für den Veröffentlichungsnachweis ist `038_community_releases.sql`. Beide Zugänge sind Umschalten der Sichtbarkeit und Aktivierung, und die Aktivierung prüft auch beim Rückruf. Die Migration braucht zwei neue Vertragsteile: die Operation `upgrade_world` und `progression.transitions`.

**Umsetzung.** `ProgressionValidator` prüft Bedingungen, Lagergrenzen, zwei Fixpunkte (ohne und mit Kartenreihenfolge), Übergänge und den Nachweis `required_path` für neue und für Altprofile. `DraftGraph` ruft ihn nach `EconomyCatalog` auf und gibt die Erreichbarkeitsrunden an `StoryCanon::check`, das nun auch die Bogenreihenfolge warnt (`arc_order`). `CommunityGate` prüft in `Sharing::visibility`, `Releases::activate` und `ReleaseWorkflow::rollback` unter der Weltsperre und belegt Freigaben in `world_releases.community_approved_at`. `validate_draft` liefert dazu `minimum_engine_version`, `asset_hashes`, `steps` und `preview_ref`, `get_preview_report` liefert `stale`. Die Spielerprojektion war schon auf `areas` und `missions` beschränkt, dort war keine Änderung nötig.

**Beleg AK 1** (Probe gegen Wegwerf-MySQL, über `apply_changes` und `validate_draft` mit `full`). Welt A hat zwei Gebiete und vier Dialogmissionen ohne Lerninhalt, fünf Gebäude und den Pflichtweg m1, Säge, m2, Steinbruch, 20 min, einsammeln, Zentrale Stufe 2, m3, Mine, 10 min, m4. Sie besteht mit den Warnungen `path_wait` (30 min) und `unreachable_level` für einen optionalen Turm. m3 verlangt `any[blueprint_owned geheimplan, mission_completed m2]`. Der Geheimplan ist nie erreichbar, die Alternative besteht trotzdem.

| Fall | Ergebnis |
|---|---|
| Zentrale Stufe 2 kostet 50 Stein, der Steinbruch liefert Stein | `exceeds_capacity` /building/hq/levels/1/costs · „50 stein übersteigen das größtmögliche Lager von 30. Kosten senken oder storage_bonus erhöhen.“ |
| Ausbau ohne Wartezeit | `insufficient_funds` /required_path/6 · „kostet 15 holz, vorhanden sind 0. Davor eine Mission wiederholen oder warten und einsammeln.“ |
| m2 verlangt den eigenen Bruchplan | `prerequisite_cycle` /missions/1/requires · „Mission m2 → Bauplan bruchplan → Mission m2. Bauplan bruchplan früher vergeben …“ |
| Gebiet Hafen ohne Eintrag (fehlender Anschluss) | `missing_condition` /areas · „Gebiet hafen hat keine Bedingung. Eintrag mit requires ergänzen …“ |
| m3 ↔ m4 | `prerequisite_cycle` /missions/2/requires · „Den Kreis lösen, etwa die erste Mission mit requires true starten lassen.“ |
| m3 verlangt m4, die Karte verlangt m3 vor m4 | `map_order_blocks` /missions/3/requires · „requires um mission_completed m3 ergänzen oder die Knoten umordnen.“ |
| Ohne Wiederholungspaket | `no_repeatable_source` /required_path/1 |
| Startbestand 100 | `invalid_storage` /base/…/starting_resources/0 · „passt nicht in das Startlager von 40.“ |
| letzter Schritt fehlt, Bau auf der Zentrale, zweite Mine, Bau außerhalb | `incomplete_path`, `occupied`, `limit`, `invalid_position` |
| 3 h statt 20 min warten | besteht, `idle_wait` „Lager für holz ist nach 40 min voll, 2 h 20 min der Wartezeit bringen nichts.“ |

Die Browserregeln (`reduce` mit `catalogRules` aus der Release-Projektion) spielen denselben Pflichtweg mit demselben Endstand wie PHP: Welt A mit Bestand 0 und den Vorräten Säge 10, Steinbruch 5 und Mine 2. In der Leerlaufvariante kappen die Lager, danach bleiben 20 Holz und 10 Stein. Die Kompassstation aus `migration.json` endet mit 2 Holz. Das Altprofil endet in PHP mit 5 Holz, wie in `expected` angegeben.

**Beleg AK 2.** Welt B (v2 ohne Basis, ohne Lerninhalt) besteht die Prüfung und wird privat veröffentlicht. Das Umschalten auf community scheitert mit `missing_base_contract`. Welt C wurde zweimal privat veröffentlicht und danach per SQL wie ein Altbestand auf community gestellt, anschließend lief der Nachtrag aus Migration 038. Der aktive Release ist für Konto 2 im Katalog sichtbar. Ein neuer basisloser Stand lässt sich einreichen, scheitert aber beim Veröffentlichen mit `missing_base_contract`, und der alte Release bleibt aktiv. Ein Rückruf auf den belegten Altrelease gelingt, auf den nie freigegebenen ersten Release nicht. Welt D (v1-Paket als Community-Altwelt) scheitert mit einem neuen v1-Paket ebenso.

**Migration.** Bei Welt C mit `upgrade_world` meldet ein Stand ohne Übergänge `missing_transition`. Ein Übergang ohne Sägeplan meldet `transition_incomplete`. Mit Übergängen besteht der Stand für neue und für Altprofile, der Release mit Basis darf in die Community, und Konto 2 sieht ihn. Für Welt D gilt dasselbe mit `migration.json`. Ein Beitrag von Konto 2, der das Wiederholungspaket entfernt, scheitert in seiner eigenen Vollprüfung gegen die ganze Welt mit `no_repeatable_source`.

**Prüfkette:** `tools/check.ps1` mit PHP-Syntax, PHP-Stil, Angular-Lint und Build lief nach dem letzten Edit mit Exit 0.

**Grenzen:** Im Browser werden Übergänge noch nicht angewendet (→ Phase 13). Der Nachtrag belegt nur heute aktive Community-Releases (→ Phase 17). Teilmengen alter Abschlüsse sichert nur die Bauplanregel ab.
