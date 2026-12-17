# Phase 6 – Lokale Releases und Entwicklervorschau erzeugen

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-030, backend/src/Authoring/, backend/src/Mcp/ und Masterplan § 5.7. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Zwei Exporte bleiben unabhängig lesbar. Ein unvollständiges Paket wird nie aktiv. Rücksetzen wechselt nur den lokalen Zeiger. Kein Werkzeug schreibt in den Live-Katalog oder liefert einen Entwurf an Spieler.

## Umsetzung

- [x] Lokalen CLI-Einstieg backend/bin/authoring.php mit validate, export und preview-import auf denselben Diensten bereitstellen. Lokalen Account-Kontext verifizieren. export_draft als lokale MCP-Hülle für den geforderten Export ergänzen. Ausgabe ist eine opake Paket-ID, kein frei wählbarer Pfad.
- [x] Nur den exakt geprüften Stand voll validieren und unveränderlich mit allen Dateien getrennt vom Draft ablegen. Vor Import Manifest, Hashes, Besitz, Versionsverträglichkeit und Basis erneut prüfen. Paket nur vollständig übernehmen. Bei Abbruch temporäre Reste isolieren, alte Zeiger erhalten.
- [x] Vorschau ausschließlich in separatem lokalen Entwicklungskatalog mit eigenem Speicherbereich importieren. Wechsel und Rücksetzen des aktiven Zeigers transaktional an Welt und erwarteten Vorgänger binden. Referenzierte Releases behalten. CLI-Beispiele, Rückweg und Bereinigung dokumentieren.
- [x] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back

**complete · 16.12.2026.** A hat auf isoliertem MySQL mit eigenen Medien und einer Mission Revision 2 erreicht. Separate Karten ersetzen die eingebetteten Startwerte auch im exportierten Weltobjekt. Sechs Variantenwarnungen zur Ersatzstufe, keine Blocker. Der Folgeentwurf ändert den Gebietsnamen. Nach Wechsel und Rücksetzen lieferten beide Releases je 12 Objekte mit 11 Medien im Manifest. Die SHA-256-Werte der aus MySQL gelesenen Inhalte stimmten jeweils mit dem Manifest überein (Dock 202b2b21…, Dock 2 f1db5f2f…). Dock ist wieder aktiv.

Falscher Prüfhash, fehlende PNG-Datei, Import durch B und falscher Vorgänger wurden abgewiesen. Beim fehlenden Medium blieb Dock aktiv. Der MCP-SDK-Client exportierte den Folgeentwurf über OAuth mit content:read und preview:read ohne Schreibrecht. Kein Deploy. Ein Prozessabbruch zwischen Umbenennen und Commit wurde nicht simuliert. Nicht registrierte Ordner bleiben isoliert, siehe [Betriebsanleitung](../../../../backend/README.md).
