# Phase 2 – Accounts und Weltbesitz trennen

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-027/028, backend/src/Migrations/sql/002 bis 013, backend/src/Auth/McpAuth.php und backend/src/OAuth/. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Ohne bestätigte lokale Datenbank läuft keine Einrichtung. Fremde IDs und unbekannte Objekte sind ununterscheidbar. Ein play-Grant verleiht weder Entwurfszugriff noch Rechte an Profilen oder Quelldateien.

## Umsetzung

- [x] Ab der nächsten freien Migration users und player_profiles erhalten. Welten, Grants, Entwürfe, Objekte, Assets, Releases und Wiederholungsschlüssel mit Fremdschlüsseln anlegen. Zusammengesetzte Weltbezüge verhindern fremde Basisreleases und aktive Zeiger. Slug pro Owner, Objekt-ID pro Welt und Art eindeutig.
- [x] In backend/src/Authoring/ einen Zugriffsdienst für MCP, CLI und Spielerwege bauen. Account aus verifiziertem Kontext, Objekt und Aktion vor jeder Auskunft prüfen. Private Entwürfe nur für ihren Owner. Sichtbarkeit, Sperre, Beitragsrichtlinie samt Revision, Basis und Ersteller speichern. Beiträge deaktiviert lassen, keine Job- oder Beitragsoperation anbieten.
- [x] Nur lokal reproduzierbar A und B mit gleichem Wunschslug und C als Spieler mit je eigenem Profil vorbereiten. Welten in Phase 5 über MCP erzeugen. Grants nur als lokale Fixture setzen. Einrichtung und Trennung von Produktionsdaten dokumentieren.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**Stand complete · lokal umgesetzt.** Migrationen 014–022 lassen users und player_profiles unverändert. Ein leerer Slug bleibt bis zur Weltanlage NULL. Objektidentität gehört zur Welt und Art, die Definition zum jeweiligen Entwurf. Die Fremdschlüssel in 016–018 binden Vorgänger, aktiven Zeiger und Basis an dieselbe Welt. 022 bindet Wiederholungen an den Ersteller des Entwurfs.

**Rechte am Code geprüft.** Access::mcp verwendet den geprüften Bearer, cli die Anmeldung, session das geprüfte Spieler-Token. Bei gleichem Scope führen fehlende und fremde Treffer über check zu not_found. Nur play und overview berücksichtigen Grants, auch für ältere Releases einer weiter aktiven Welt. Profilabfragen verlangen die eigene user_id. Entwürfe und Quellen verlangen Besitz. Schreibende Aufrufer prüfen draft mit write=true innerhalb der Transaktion. Listen in Phase 3 müssen dieselben Bedingungen vor der Paginierung anwenden. MCP-Freischaltung folgt in Phase 5, Auslieferung in Phase 7.

**Lokale Einrichtung.** Ausschließlich eine eigene leere MySQL-Datenbank questoria_m1_local mit gleichnamigem, auf diese Datenbank beschränktem Benutzer auf 127.0.0.1 Port 3306 verwenden. Kein Tunnel, keine Produktionskopie. In der lokalen backend/.env APP_ENV=local, DB_HOST=127.0.0.1, DB_PORT=3306 und DB_NAME sowie DB_USER jeweils auf questoria_m1_local setzen. DB_PASS und Sitzungsschlüssel ausschließlich lokal hinterlegen. Vor dem Start des Backends mit automatischen Migrationen das Ziel prüfen. Die Bestätigung gilt nur für das Fixture-Skript.

In PowerShell im Projektstamm drei verschiedene Kennwörter als Prozessvariablen QUESTORIA_LOCAL_A, QUESTORIA_LOCAL_B und QUESTORIA_LOCAL_C bereitstellen. `php backend/bin/local-accounts.php --confirm=questoria_m1_local init` migriert und richtet m1-a@example.invalid, m1-b@example.invalid und m1-c@example.invalid mit je einem Profil ein. Wiederholung prüft bestehende Identitäten ohne Kennwortwechsel. A und B verwenden erst in Phase 5 per MCP jeweils m1-insel. Für C beim selben CLI-Aufruf init durch grant oder revoke ersetzen und die von MCP gelieferte Welt-ID als letztes Argument anfügen.

**Nachweis.** Beide PHP-Dateien bestehen php -l. Ohne Bestätigung und mit Bestätigung bei abweichender Konfiguration brach das Skript vor der Verbindung mit Exit 1 ab. 🟡 Kein bestätigtes lokales Ziel. DDL, Wiederholung der Einrichtung, fremde Zeiger und die A/B/C-Rechtematrix bleiben auf MySQL ungeprüft. Keine Konten oder Welten angelegt, kein Deploy.
