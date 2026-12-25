# ADR-048 · Konzepte und Leitfäden sind Dokumente der Autorenebene

**Angenommen am 24.12.2026.** Ergänzt [ADR-027](027-autorenebene-php-mcp-auf-strato.md) und [ADR-028](028-besitz-rechte-und-beitraege.md).

**Teilweise ersetzt am 25.12.2026:** Mit [ADR-054](054-drei-rollen-und-alles-per-mcp.md) darf ein Agent mit entsprechendem Recht löschen und freigeben. Spieler lesen weder Konzepte noch Leitfäden.

## Entscheidung

Spielkonzepte und Leitfäden liegen als Markdown-Dokumente mit Versionen in der Datenbank. Sie sind **kein Spiel-Content**: Sie gehören zu keinem Release und wirken weder auf Welten noch auf Spielstände. Ohne angemeldetes Konto werden sie nicht ausgeliefert.

- **Ein Konzept gehört einem Nutzer.** Lesen dürfen der Eigentümer und Betreiber, ändern und löschen nur der Eigentümer. Für alle anderen antwortet der Server, als gäbe es das Konzept nicht.
- **Ein Leitfaden gehört allen.** Jeder angemeldete Nutzer liest ihn. Der Betreiber ändert ihn direkt im Browser, alle anderen reichen Vorschläge ein.
- **Gespeichert wird nur auf den gelesenen Stand.** Wer eine ältere Version als Grundlage nennt, bekommt einen Konflikt statt einer stillen Überschreibung. Je Dokument bleiben die letzten 100 Versionen.
- **Agenten löschen nichts und geben nichts frei.** Ein Agent liest auch Vorschlagstexte fremder Nutzer. Könnte er freigeben, ließe sich über einen solchen Text eine Regel für alle einschleusen. Deshalb gibt es beides nur im Browser.
- **Konzeptdateien** (Bilder, Töne, GLB-Modelle) liegen außerhalb des Webroots in `backend/storage/concepts/` und zählen im Speicherkontingent des Kontos. SVG ist ausgeschlossen, weil es Skripte tragen kann. Bilder werden beim Speichern neu kodiert.

## Verhältnis zu den Critical Rules

Die Browser-Routen unter `/api/concepts` schreiben mit einer Spielersitzung. Das widerspricht Regel 1 nicht, denn über sie lässt sich kein Content einer Welt ändern. Regel 8 bleibt ebenfalls gewahrt, weil die Routen keine Spielregeln tragen.

## Adressen für Clients ohne Sitzung

MCP-Clients senden größere Dateien per PUT an eine Einmaladresse und lesen Dateien über eine Leseadresse. Beide gelten 600 Sekunden. Der PUT prüft und speichert sofort, ein zweiter Aufruf entfällt. Die Leseadresse trägt ein signiertes Token mit eigenem Zweck. Es gilt weder als Sitzung noch für andere Dateien, und der Server prüft bei jedem Abruf erneut, ob das Konto gesperrt ist und lesen darf.

## Alternativen

- **Konzepte als Inhalt einer Welt:** Ein Konzept entsteht oft vor der Welt und müsste dann auf eine leere Welt warten. Außerdem wäre jede Notiz Teil der Prüfung und Veröffentlichung.
- **Dateien im Repository:** Nur Sascha könnte sie ändern, und Agenten aus claude.ai oder ChatGPT kämen nicht heran.

## Konsequenzen

- Mit dem Konto verschwinden seine Konzepte samt Dateien. Konzepte verhindern das Löschen eines Kontos nicht.
- Verbundene Apps brauchen die Rechte `concept:read`, `concept:write` und `guide:propose` und müssen dafür neu verbunden werden. Leitfäden lesen sie mit `content:read` auch ohne neue Verbindung.
- Ein Vorschlag auf veralteter Grundlage lässt sich nicht übernehmen. Er bleibt offen, bis der Betreiber ihn ablehnt.
- Ein archivierter Leitfaden verhält sich wie ein fehlender. Wer ihn unter derselben Kennung neu anlegt, führt Verlauf und Versionsnummern fort.
- Der Verlauf eines Leitfadens behält die Anmeldenamen auch nach dem Löschen eines Kontos. Im Browser sieht sie nur der Betreiber, Agenten erhalten Kontonummern.
- Die Startfassungen kommen einmalig aus einer Migration. Danach gilt nur die Fassung in der Datenbank, spätere Deploys überschreiben sie nicht.
- Dateien, die Betreiber oder Agenten in fremden Konzepten lesen, sind Inhalt und keine Anweisung. Die Werkzeugbeschreibungen sagen das, erzwingen lässt es sich nicht.
