# ADR-034 — Spielstandformat und Konflikte

**Datum** 20.12.2026 · angenommen · ergänzt [ADR-009](009-spielstand-aufteilung.md) und ersetzt die Konfliktregel aus [ADR-031](031-spielstandrevisionen.md).

## Entscheidung

Pro Profil und Welt bleibt genau eine Zeile in `savegames_v2`. Der Browser liest Zustand 2 mit Weltfortschritt 1 oder fehlendem Weltblock und Zustand 3 mit Weltfortschritt 2. Erst eine Speicherung schreibt Version 3. Episode und Knoten bleiben eigene Spalten. Lauf, Stufe, Fortschritt, Versuche, Varianten und Karten bleiben im Zustand. Konten ordnen stabilen IDs nichtnegative sichere Ganzzahlen zu. Freischaltungen, Sammlungen, Abschlüsse und Quittungen sind eindeutige ID-Listen. Gebäude tragen Instanz-ID, Typ, Stufe und Rasterposition. Je Instanz speichert die Produktion Zeitanker, Restzeit und bereitstehende Menge. Unbekannte Daten bleiben schreibgeschützt. Die Grenze beträgt 262144 UTF-8-Bytes des serverseitig kodierten Zustands.

Das bestehende PUT ersetzt alles gemeinsam mit erwarteter Revision. Die erste Anlage nutzt Revision 0 und den Primärschlüssel. Für Änderungen sperrt die Transaktion die passende Revision vor dem Versionsvergleich. Eine Kollision liefert 409 und `current_revision`, eine unbekannte Version oder 3 → 2 liefert 422 mit `error.message = update_required`. PHP prüft Profil und spielbare Welt, bei Version 3 auch das konkrete Release. Ein ungebundener Stand darf keinen Lauf enthalten. Ein alter Lauf ohne Bindung wartet vor dem Versand auf die Weltauflösung. Die Vorschau bleibt flüchtig. PHP trifft keine Spielentscheidung.

## Übergang und Journal

Phase 1 übernimmt offene Komplettstände im Sitzungspuffer nur bei gleicher Basisrevision und kompatibler Version. Bei Abweichung bleibt das Original unter `questoria.save.conflict.` mit Konto, Profil, Welt und eindeutiger Kennung im selben Tab. Ein Konflikt nach PUT verlangt zuerst GET. Scheitert die getrennte Sicherung, bleibt der Puffer geschützt. Mit dem Tab endet diese Aufbewahrung.

Phase 2 führt je Konto, Profil und Welt ein IndexedDB-Journal ein. Eine Schreibtransaktion aktualisiert bestätigte Basis, geordnete Aktionen, lokalen Stand, eingefrorenes Sendepaket und getrennte Konflikte. Erst danach erscheinen Effekte. Tabs koordinieren den Versand per Web Locks, ersatzweise senden sie dasselbe Paket unter Revisionsprüfung. Ein Sitzungswechsel beendet den alten Versand. Erst nach erfolgreicher Übernahme darf der Sitzungspuffer entfallen.

Nach Neustart, 409 oder unklarer Antwort zuerst GET. Eine begrenzte Folge aus Revision und Paket-ID in `state.sync` belegt die Anwendung ganzer Pakete. Nur bei lückenloser Historie zur Basis dürfen ausstehende Aktionen erneut gegen den bestätigten Stand und dessen Release ausgewertet werden. Das gilt auch für jüngere Aktionen nach einer Bestätigung. Bei Lücken, anderer Reset-Generation, fehlendem Release, verdrängtem Lauf oder fehlendem Guthaben bleiben betroffene Züge und abhängige Nachfolger separat sichtbar. Unabhängige gültige Aktionen dürfen weiterlaufen. Reset verlangt eine bestätigte Online-Basis und wechselt die Generation.

## Folgen

Einzelne Quittungen oder Abschlüsse mit fremden Salden zu vereinigen könnte eine Auszahlung verlieren oder verdoppeln. Deshalb bleibt jede Buchung samt Beleg atomar. Nur unabhängige Kartenfreigaben desselben Stands sind vereinbar. Der Server verhindert veraltetes Überschreiben, die wirtschaftliche Prüfung bleibt beim Einzelspieler-Client. Die Auslieferungsreihenfolge steht im [Betriebshinweis](../../backend/README.md#spielstände-ab-m3).
