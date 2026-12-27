# ADR-055 · Eine Auftragswarteschlange für Medien und Entwicklung

**Angenommen am 25.12.2026.** Wirksam mit der [Entwicklungssteuerung](../archive/2026-12/2026-12-25_entwicklungssteuerung/README.md). Erweitert [ADR-033](033-desktop-worker-und-medienvertrag.md).

**Geändert am 27.12.2026:** Abnahme und Planfreigabe sind entfallen. Aufträge aus einem Plan sind sofort offen, gemeldete Ergebnisse sofort fertig. Nur über Vorschläge entscheidet weiterhin der Betreiber.

## Kontext

Für Bilder, Sprache und Szenen gibt es eine Warteschlange mit Übernahme, Leihe und Ergebnis. Für Entwicklungsarbeit fehlt sie; sie liegt in Planungsdateien, die nur ein Agent mit Zugriff auf das Repository liest.

## Entscheidung

- Die Tabelle `jobs` bekommt die Arten `plan`, `implement`, `content`, `asset` mit Priorität, Vorgängern und Verlauf. Es gibt keine zweite Warteschlange.
- Vorschläge sind Spielkonzepte mit einem Zustand. Annehmen erzeugt einen Planauftrag, der Plan erzeugt die Folgeaufträge.
- Die Warteschlange hält, **was** zu tun ist und wie es steht. Der technische Plan bleibt als Datei im Repository; der Auftrag nennt Pfad und Commit.
- Testaufträge und Test-Agenten gibt es nicht. Belege gehören ins Ergebnis des Auftrags.

## Alternativen

- **Eigene Warteschlange für Entwicklung:** zwei Übernahme- und Leihregeln, die auseinanderlaufen.
- **Externer Tracker:** kein Zugriff über die Questoria-Verbindung am Telefon, zweiter Bestand.

## Konsequenzen

- Medienaufträge und Worker bleiben unverändert. Entwicklungsaufträge sind an das Konto gebunden statt an die Verbindung, zählen in kein Medienkontingent und haben eine längere Leihe.
- Wird ein Vorgänger abgebrochen, gehen offene Aufträge, die auf ihn warten, auf `blocked`. Setzt der Betreiber sie fort, entfällt diese Abhängigkeit.
- Kein Agent startet von selbst. Ein Auftrag wartet, bis eine Sitzung ihn abholt.
