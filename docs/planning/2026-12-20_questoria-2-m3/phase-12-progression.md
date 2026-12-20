# Phase 12 · Story, Erreichbarkeit und Community

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · B/Authoring/{StoryCanon,DraftGraph,DraftValidator,DraftReader,ContributionPolicy,ContributionReview,MergePlan,Releases,ReleaseWorkflow,Sharing}.php, T/schemas/v2/, Masterplan §§ 4, 6 und 8. StoryCanon prüft heute die Autorenbezüge. Sichtbarkeit und Aktivierung sind getrennte Wege.

## Umsetzung

- [ ] ADR-038 zur Erreichbarkeit und Bestandsregel anlegen. progression.areas und .missions ordnen IDs genau eine Bedingung zu. Erlaubt sind true für Start, mission_completed(id), base_level_at_least(level), building_level_at_least(id,level), blueprint_owned(id) sowie nichtleere all/any. Je Ausdruck ein Schlüssel. Story-Bogen, world_bible, Gebietsfolge, Missionsverweise, Anschluss und Fakten über StoryCanon::check abgleichen. Nur Spielbedingungen projizieren. Kartenreihenfolge und Nebel dürfen den Pflichtweg nicht zusätzlich sperren.
- [ ] In B/Authoring/ProgressionValidator.php zuerst vom Start aus bis zum Fixpunkt erreichbare Missionen, Pläne, Gebäudestufen und garantierte Quellen markieren. any mit erreichbarem Ausgang zulassen. Fehlende IDs und unerreichbare Zyklen mit Pfad melden. Als zweiten Nachweis progression.required_path als geordnete Liste aus Mission mit Wiederholungszahl, build mit Position, upgrade, wait mit Dauer und collect mit Instanz simulieren. Benannte Bauinstanzen im Nachweis, kein Ausführen von Spielercode. Nur garantierte Mindestbeträge, Lager, Restzeiten, Slots und alle Kosten berücksichtigen. Keine Zufallsgewinne, Perfektwertung oder optionalen Ziele voraussetzen.
- [ ] Nachweis muss alle Pflichtgebiete, Missionen und HQ-Stufen vom leeren Stand erreichen. Für jeden verbrauchbaren Pflichtrohstoff eine bereits zugängliche wiederholbare Quelle verlangen, bevor er anderweitig ausgegeben werden kann. Platz für Pflichtbau durch passendes Raster und Höchstzahlen nachweisen. Unmögliche Summen, ungültige Lager, Überläufe und unvollständige Nachweise blockieren. Auffällige Wartezeiten mit konkreter Dauer ausgeben. Gleiche dokumentierte Zahlenbeispiele in Browser und Autorenprüfung nachvollziehen.
- [ ] Für neue v2-Basiswelten vollständigen Vertrag verlangen. Private Story- und Mechanikentwürfe ohne Basis zulassen. Community beim Wechsel über Sharing::visibility und bei Releases::activate unter Weltsperre aus dem tatsächlichen Paket prüfen, inklusive v1-Paketen aus älteren Reviews. Bereits aktive Altveröffentlichungen weiter ausliefern, echten Rückruf auf früher dort freigegebenen Stand ermöglichen. Dafür bisherigen Veröffentlichungsnachweis prüfen, bei fehlendem Beleg keine neue Freigabe über Rollback. Keine Prüfung allein bei submit_for_review.
- [ ] Für Altwelten Migration als MCP-Beispiel über apply_changes auf neuer Revision liefern. Stabile IDs bewahren, Start-HQ samt Ersatzausstattung für bereits abgeschlossene Pflichtmissionen über einmaligen Übergang je alter Mission zuweisen. Erstbelohnungen nicht pauschal wiederholen. Diff und Beitrag vor Übernahme gegen die zusammengesetzte Welt prüfen. validate_draft liefert Fehler, Warnungen, getestete Revision, Engine, Asset-Hashes, Prüfschritte und Vorschauverweis. Veraltete Prüfungen nach Änderung entwerten.

## Abnahmekriterien

- [ ] Unbezahlbarer Ausbau trotz nominell vorhandener Quelle, selbst gesperrter Bauplan, fehlender Anschluss und reiner Zyklus blockieren mit konkreter Abhilfe. Eine erreichbare Alternative besteht.
- [ ] Alte aktive Veröffentlichung bleibt spielbar. Ein neuer basisloser Community-Release scheitert über beide Zugänge. Eine private Welt ohne Lerninhalt besteht.

## Report-Back
