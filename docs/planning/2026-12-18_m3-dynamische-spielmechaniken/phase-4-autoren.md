# Phase 4 · MCP, Validierung und sichere Vergabe

## Kontext

[Kontrakt und Prüfweg](README.md) · [Konventionen](../../conventions/) · `backend/src/Mcp/ContentSchemaCatalog.php`, `backend/src/Authoring/{DraftBatch,DraftReader,DraftValidator,DraftGraph,AssetValidator,VariantRules,DraftPreview,Releases}.php`, `backend/src/{Controllers/SavegameController,Repositories/SavegameRepository,Validators/SavegameValidator}.php`, `data/_authoring/schemas/v1/` und M3-Vergabevertrag. DraftBatch ordnet Missionen episode_id zu. Die Spieler-API liefert nur geschützte Inhalte.

## Umsetzung

- [ ] get_capabilities und get_schema mit den tatsächlich spielbaren Mechaniken abgleichen. Je Typ Version, Funktion, Pflicht- und Wahlfelder, Defaults, Wertebereiche, Ausgaben, Referenzregeln, Zusammenspiel sowie ein ausführbares minimales und ein komplexes Beispiel maschinenlesbar ausliefern. Vorversion lesbar halten. Gleiche Schemas in Entwicklung und ausgelieferten Ressourcen sicherstellen.
- [ ] list_content, get_content, upsert_content, upsert_mission, apply_changes, validate_draft und get_draft_diff einschließlich Batch-Referenzen, Revisionen, Vorschau, Berechtigungen und unveränderlicher Release-Snapshots durchgängig unterstützen. Zugriff auf Pool und Medien an dieselben Grenzen binden. Keine zusätzlichen Rundennetzwerkeingriffe außerhalb der üblichen Speicherpunkte.
- [ ] Vollständigen Ablauf pro Variante einschließlich Rundenwechsel statisch prüfen. Erreichbarkeit, Vollständigkeit, Ausgabereihenfolge, Typen, unbekannte Operationen, Auswahlbedingungen, Medien, Karten und unzulässige Verweise erfassen. Erst zur Laufzeit bekannte Werte nach Auflösung prüfen. Fehler mit Code, konkretem Pfad und Korrekturhinweis melden. Fehlerhafte Schritte vergeben nichts.
- [ ] Für die Pflichtintegration bestehende reward-Ereignisse und Karten mit M3-MissionResult verbinden. Server prüft Profil, Welt, Release, freigegebene Vergabe, Revision, zulässigen Zeitpunkt und eindeutige Quittung beim Speichern. Keine frei gelieferten Beträge, IDs oder correct-Flags als Nachweis akzeptieren. Kann eine geschützte Bedingung nicht belegt werden, Vergabe verweigern und den Konflikt vor Freigabe im ADR festhalten. Keine zweite Spiel-Engine in PHP.
- [ ] Quittung und Bestandsänderung atomar speichern. Je Profil, Welt, Mission, stabiler Laufkennung, Vergabestelle und gegebenenfalls Runde deduplizieren. Erstabschluss separat laufübergreifend sperren. Releasewechsel darf den Erstabschluss nicht zurücksetzen. Legacy-Karte und neue Vergabe nicht doppelt zählen. Grenzen des Nachweises und Authoring-Ablauf dokumentieren.

## Abnahmekriterien

- [ ] Ein Agent kann über die Werkzeugbeschreibungen einen vollständigen Entwurf schreiben, lesen, ändern, vergleichen und validieren. Fehlerfälle einschließlich fremder Assets und Vorwärtsreferenzen sind lokalisierbar.
- [ ] Doppelklick, Neuladen, Wiederholung, Timeout, konkurrierende Geräte, geänderte Nutzdaten und Vorschau erzeugen keine unberechtigte oder doppelte Gutschrift. Ein zweites Profil bleibt unabhängig.

## Report-Back
