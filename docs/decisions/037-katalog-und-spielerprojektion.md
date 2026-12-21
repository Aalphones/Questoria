# ADR-037 · Katalogversion und Spieldaten

Angenommen am 21.12.2026 für M3.

## Entscheidung

Der Weltentwurf bestimmt das Schema. Ohne Versionsfeld gilt v1. Der explizite Wert 2 wählt v2 für alle Definitionen, auch für Objekte vor dem Weltdokument in derselben Änderung. Die einmalige Weltanlage und die Revisionssperre verhindern einen stillen Wechsel. Für die spätere Migration bestehender Welten ist ein eigener geprüfter Übergang erforderlich.

Beide Kataloge sind eigenständig und enthalten ausschließlich lokale Verweise. Das Backend lädt sie aus dem Toolkit oder den separat synchronisierten Ressourcen. Die Freigabe über `ContentSchemaCatalog::versions` gilt für Auskunft, Änderungen und Aktivierung. Bis der Basisbildschirm spielbar ist, schaltet nur die isolierte lokale Umgebung v2 frei. Ein vorhandener Katalog auf dem Dateisystem genügt dafür nicht.

Das geprüfte Paket trägt das Paar aus Schema und Mindestversion der Engine im unveränderlichen Manifest. Zulässig sind 1/1 und lokal 2/2. Der Browser prüft zusätzlich Welt, Release und Form der Weltantwort. So lehnen ältere Clients ein Paket mit neuen Vergaberegeln vor dem Spielen ab. Die Version des Spielstands bleibt unabhängig.

## Grenze zwischen Autoren und Spielern

Vorschau und Release verwenden denselben ContentReader hinter den jeweiligen Zugriffsprüfungen. Die Weltantwort enthält die Spielkarte sowie bei v2 die Felder aus der Positivliste für `economy[Art][ID]`. Weder Bildstil noch Kanon, Ablösemarker oder der Nachweis `required_path` gehören in die Spielerantwort. Das Kartenereignis bleibt inline. Belohnungspakete erhalten eigene Objekt-IDs und sind über die Eventroute unerreichbar.

Die Engine übersetzt den Katalog einmal pro geladener Weltversion in die Regeln für [Vergabe](035-missionsergebnis-und-vergabe.md) und [Basis](036-basis-und-produktion.md). Vor dem Nachholen offener Züge lädt sie die Regeln der beteiligten Releases. Ändert ein anderer Tab die Bindung währenddessen, bricht die Schreibtransaktion ohne Änderung ab und startet nach dem Nachladen erneut. Ein fehlendes Release ergibt einen Konflikt, ein Transportfehler lässt das Journal unverändert. Der Regelcache endet mit der Sitzung.

## Folgen

Änderungen an gemeinsamen Schemafeldern müssen in beiden Versionen geprüft werden. Der Beitrag darf nur erlaubte Arten ändern. Die Vollprüfung löst jedes Medium im jeweiligen Entwurfskontext auf und übernimmt dessen Hash ins Paket. Erreichbarkeit, Release-Kompatibilität und produktive Freigabe folgen getrennt in den Phasen 12 bis 14.
