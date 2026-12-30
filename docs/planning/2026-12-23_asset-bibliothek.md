# Gemeinsame Asset-Bibliothek

**Stand:** im gemeinsamen technischen Paket umgesetzt; freischalten durch normalen Rollout.
**Ziel:** Medien finden, sicher übernehmen und als nachvollziehbare Varianten dauerhaft erhalten.

## Datenhaltung und Rechte

Bestehende weltbezogene Assets sind weiterhin die einzigen spielbaren Dateien. Die
Migration 059 ergänzt drei schlanke InnoDB-Tabellen: unveränderliche Versionsfamilien,
explizite Freigaben pro konkreter Version und gerichtete Übernahmeverweise. Es gibt
weder eine veränderbare `latest`-Datei noch einen zweiten Asset-Speicher. Eine bestehende
Mission oder ein historisches Release referenziert weiterhin seine exakte Asset-ID.
Eine ältere Fassung wird durch Auswahl dieser ID wiederverwendet, nie durch Überschreiben.

- Eigene Weltarchive bleiben wie bisher mit `search_assets` auffindbar, inklusive
  Fuzzy-/Wildcard-Suche, Metadatenreparatur und Generierungs-Schlagworten.
- Bewusst wiederverwendbare fertige Dateien werden als Versionen registriert.
  Eigenes oder freigegebenes Bibliotheksmedium kann in die eigene Zielwelt übernommen
  werden. Der Server prüft Hash, Größe, Zielwelt, Lizenz, Rechte und Quota; bei geeignetem
  Dateisystem entsteht ein physischer Hardlink, nicht eine zweite Datei. Wiederholung
  dedupliziert kompatible IDs und bewahrt die Herkunft.
- Eine Veränderung ist eine neue, zuvor normal hochgeladene oder erzeugte Datei
  mit exakter Eltern-ID, unveränderlicher Versionsnummer und erwarteter aktueller
  Familienversion. Unterschiedliche Varianten können vom gleichen Vorfahren abstammen.
  Gleiche Bytes werden innerhalb der Familie nicht erneut registriert.
- Versionen, Vorschauen und Übernahme-Referenzen bleiben auch bei Bereinigungen
  geschützt. Metadaten zur Auffindbarkeit können über das vorhandene Werkzeug korrigiert
  werden, ohne Datei, Versionsherkunft, Lizenz oder Credit auszutauschen.
- Ein Creator sieht fremde Bibliotheksversionen ausschließlich nach expliziter,
  kontobezogener Freigabe. Ein spielbares Release oder Weltfreigabe erteilt kein Remixrecht.
  Freigabe gilt nicht für spätere Revisionen. Widerruf stoppt neue Übernahmen und neue
  Vorschauabrufe, nicht die schon berechtigt übernommenen Assets oder alten Releases.
  CC0/CC-BY oder eigene Werke sind erlaubt, Credits bei CC-BY Pflicht. Nicht-freie
  Übernahmeketten können nicht weiterfreigegeben werden. Private Quellkennungen,
  Entwurfs- und Auftragsdaten werden bei fremden Versionen ausgeblendet.

## Quellpakete und Speichergrenzen

Die editierbare Quelldatei bleibt lokal/im vorhandenen freigegebenen Asset-Archiv.
Die Bibliothek speichert optional eine undurchsichtige Quellpaket-Kennung
(`source_ref`), keine Pfade, Link-Tokens, privaten Blender-Dateien oder Server-Bearbeitungsruntime.
Spielbare GLB bis 20 MiB, Bilder bis 8 MiB, Audio bis 10 MiB wie bisher.
Vorschaubild optional aus einem eigenen geprüften Asset, die Lizenz des Bildes
wird bei einer Freigabe ebenfalls geprüft. Keine Erweiterung des Shared-Webspace-Budgets.

## MCP-Ablauf

1. `search_assets(scope:"own",query:"holz keyc*")`, anschließend
   `search_asset_library` mit Rolle, Tags, Name, Stil, Herkunft oder exakter Asset-ID.
2. Eigenes fertiges Asset: `register_asset_version(world_id,asset_id,credit,preview_asset_id?,source_ref?)`.
   Rückgabe enthält die konkrete Familie/Version; `get_asset_history(asset_id)` listet
   zugriffsberechtigte ältere Versionen.
3. Neue Variante normal hochladen bzw. generieren, dann
   `register_asset_version(world_id,new_asset_id,parent_asset_id,expected_version,credit)`
   mit gleichen Lizenzangaben und Credits. Bei Konflikt aktuelle Historie lesen, alte
   Versionen unangetastet lassen.
4. Übernahme: `reuse_asset(source_world_id,world_id,asset_id,draft_id?)`,
   Rückgabe-ID in Content einsetzen. Bei fremdem Asset zunächst muss dessen Owner
   `set_asset_grant(asset_id,username,enabled:true)` setzen; widerrufen mit false.
   `list_asset_grants` zeigt berechtigte Freigaben. `get_library_asset` liest die Version
   bzw. optional ihr verknüpftes Vorschaubild; befristete Leseadresse prüft das Recht erneut.
5. Alte Fassung im neuen Entwurf: deren Asset-ID auswählen, regulär validieren und
   publizieren. Die Version der bisherigen veröffentlichten Welt wird niemals geändert.
   Mit set_asset_version_archived kann eine alte Fassung in der normalen Suche
   ausgeblendet und wiederhergestellt werden. Die exakte ID und Historie bleiben erreichbar.

## Abnahme

`tools/assets/library-probe.php`: tatsächliche MCP-Dispatcher-Aufrufe und reale
physische Prüfsummen in isolierter SQL-Fixture, drei Accounts; Versionskonflikt,
Abzweigung, identische Byteerkennung, Fuzzy-/Stil-/Herkunftsfilter, Rechte für fremde
Versionen/Vorschau, Grant/Widerruf, Hardlink und unveränderte Quell-/Zieldateien,
anhaltende lokale Nutzung nach Widerruf und verbotene Weitergabe entlang einer
Kopierkette. Bestehende Asset-Upload- und Metadaten-Regression bleibt abgedeckt.

Zusätzlich in einer leeren MariaDB 11.8.9/InnoDB-Datenbank die unveränderte Migration
059 zwischen `tools/assets/version-mariadb-probe-before.sql` und
`tools/assets/version-mariadb-probe-after.sql` ausgeführt: acht echte CHECK-
Assertionen für Version, Elternreferenz, Freigabe, Widerruf, Kopie und Herkunft bestanden.
