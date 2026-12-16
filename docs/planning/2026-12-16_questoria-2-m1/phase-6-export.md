# Phase 6 – Lokale Releases und Entwicklervorschau erzeugen

## Kontext

[Vertrag und Reihenfolge](README.md) · ADR-030, backend/src/Authoring/, backend/src/Mcp/ und Masterplan § 5.7. Konventionen unter docs/conventions/ für die betroffenen Dateien beachten.

## Akzeptanzkriterien

Zwei Exporte bleiben unabhängig lesbar. Ein unvollständiges Paket wird nie aktiv. Rücksetzen wechselt nur den lokalen Zeiger. Kein Werkzeug schreibt in den Live-Katalog oder liefert einen Entwurf an Spieler.

## Umsetzung

- [ ] Lokalen CLI-Einstieg backend/bin/authoring.php mit validate, export und preview-import auf denselben Diensten bereitstellen. Lokalen Account-Kontext verifizieren. export_draft als lokale MCP-Hülle für den geforderten Export ergänzen. Ausgabe ist eine opake Paket-ID, kein frei wählbarer Pfad.
- [ ] Nur den exakt geprüften Stand voll validieren und unveränderlich mit allen Dateien getrennt vom Draft ablegen. Vor Import Manifest, Hashes, Besitz, Versionsverträglichkeit und Basis erneut prüfen. Paket nur vollständig übernehmen. Bei Abbruch temporäre Reste isolieren, alte Zeiger erhalten.
- [ ] Vorschau ausschließlich in separatem lokalen Entwicklungskatalog mit eigenem Speicherbereich importieren. Wechsel und Rücksetzen des aktiven Zeigers transaktional an Welt und erwarteten Vorgänger binden. Referenzierte Releases behalten. CLI-Beispiele, Rückweg und Bereinigung dokumentieren.
- [ ] Ergebnis und offene Grenzen unten festhalten. Phasenstand in README und STATE.md nachführen.

## Report-Back
