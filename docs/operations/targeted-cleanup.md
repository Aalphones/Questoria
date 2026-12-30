# Gezielte Entwurf-/Medien-Bereinigung

Nur Betreiber für eigene Welten mit `development:approve`. Kein allgemeiner
Garbage Collector und kein SQL-/Dateisystemzugriff am Produktionsserver.
Die beiden MCP-Werkzeuge gelten erst nach Backend-Deploy. Der Benutzer muss
den Prüfbericht sehen und die konkrete Bereinigung ausdrücklich freigeben.
Auftragsdaten, Kennungen, historische Releases und Spielstände bleiben erhalten.

## Ablauf

1. Einen Entwicklung-Auftrag für die genaue Bereinigung übernehmen
   (`claim_job`). Titel enthält „Bereinigung/bereinigen“, Beschreibung nennt
   Welt und Entwurf sowie bei Korrekturvarianten jede einzelne Medienkennung.
2. `inspect_targeted_cleanup`: `cleanup_job_id`, `world_id`, `draft_id`,
   `mode`, `asset_ids`. Bei `reserved_draft` leeres Array, bei `media`
   explizit 1–50 Medienkennungen. Der Bericht ist rein lesend. Bei
   `reserved_draft` enthält er alle dem Entwurf zugeordneten Kandidaten, bei
   `media` pro Datei Größe, Hash, `blockers`, `can_remove`, `is_removed`.
3. Dem Benutzer den konkreten Bericht inklusive zu entfernender und zu
   behaltender Einträge zeigen. Erst nach Freigabe `apply_targeted_cleanup`
   mit denselben Parametern, `confirm_world_id`, `confirm_draft_id` und dem
   unveränderten `confirmation_hash` aufrufen. Der Server prüft erneut unter
   Sperre. Geänderte Berichte müssen erneut bestätigt werden.
4. Eine unpublizierte reservierte Welt darf nur dann zurückgezogen werden,
   wenn sie keinen Release, keinen zweiten Entwurf, keine Freigaben,
   Spielstände, Konzept- oder sonstigen Abhängigkeiten hat. Der Entwurf wird
   geschlossen, seine Definitionen entfernt. Erwähnungen in eigenen
   Konzepttexten ohne direkte Weltverknüpfung werden mit exakter
   Dokument-ID und Version gemeldet. Nur wenn der Benutzer nach Sichtung
   bestätigt, dass sie reine Historie sind, nochmals mit diesen exakten
   `historical_document_refs` prüfen und den neuen Bericht bestätigen.
   Direkte Verknüpfungen, Leitfäden und fremde Konzepte bleiben Blocker.
   Welt-/Entwurfs-Tombstones,
   Objektkennungen und Auftragshistorie bleiben. Folgende
   Medienbereinigung ist ein eigener, bestätigter Aufruf.
5. Bei abgeschlossenem Entwurf darf `media` nur die im Auftrag genannten
   generierten Worker-Varianten löschen. Bei einer soeben zurückgezogenen
   reservierten Welt sind nur Medien des exakten, geschlossenen Entwurfs
   berechtigungsfähig. Freigegebene, geteilte, fremde, als Anker/Quelle
   gekennzeichnete Medien bleiben. Auch andere Welten, alte Releases,
   Vorschau-/Revisionspakete, Entwürfe, Aufträge, Konzepte und Spielstände
   gelten als mögliche Referenz. Ein unprüfbares Paket blockiert die
   Löschung. Ein fertig gemeldeter Medienauftrag mit dieser Datei als Ausgabe
   allein ist Historie und keine Verwendung; andere Auftragseingaben zählen
   weiter als möglicher Quellbezug.
6. Dateien werden vor dem Entfernen als ausrangiert markiert und vor
   `unlink` nochmals unmittelbar geprüft. Die Kennung samt Signatur bleibt
   reserviert, zurückgewonnene Bytes werden im Bericht aufgeführt. Bei Abbruch
   neu prüfen; ausgeführte Löschungen werden als solche gemeldet. Keine
   Wiederholung mit einem alten Prüfhash. Keine Blocker ignorieren.
7. Ergebnis aufzeichnen; erst bei nachgewiesener Erledigung
   `complete_job`. Wenn Referenzen die Bereinigung verhindern, genau diese
   benennen und geschützte Dateien nicht löschen.

Ein Push auf master allein führt diese Schritte nicht auf dem Server aus.
