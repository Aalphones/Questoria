# ADR-034 — Spielstandformat und Konflikte

**Datum** 20.12.2026 · angenommen · ergänzt [ADR-009](009-spielstand-aufteilung.md) und ersetzt die Konfliktregel aus [ADR-031](031-spielstandrevisionen.md).

## Entscheidung

Pro Profil und Welt bleibt genau eine Zeile in `savegames_v2`. Der Browser liest Zustand 2 mit Weltfortschritt 1 oder fehlendem Weltblock und Zustand 3 mit Weltfortschritt 2. Erst eine Speicherung schreibt Version 3. Episode und Knoten bleiben eigene Spalten. Lauf, Stufe, Fortschritt, Versuche, Varianten und Karten bleiben im Zustand. Konten ordnen stabilen IDs nichtnegative sichere Ganzzahlen zu. Freischaltungen, Sammlungen, Abschlüsse und Quittungen sind eindeutige ID-Listen. Gebäude tragen Instanz-ID, Typ, Stufe und Rasterposition. Je Instanz speichert die Produktion Zeitanker, Restzeit und bereitstehende Menge. Unbekannte Daten bleiben schreibgeschützt. Die Grenze beträgt 262144 UTF-8-Bytes des serverseitig kodierten Zustands.

Das bestehende PUT ersetzt alles gemeinsam mit erwarteter Revision. Die erste Anlage nutzt Revision 0 und den Primärschlüssel. Für Änderungen sperrt die Transaktion die passende Revision vor dem Versionsvergleich. Eine Kollision liefert 409 und `current_revision`, eine unbekannte Version oder 3 → 2 liefert 422 mit `error.message = update_required`. PHP prüft Profil und spielbare Welt, bei Version 3 auch das konkrete Release. Ein ungebundener Stand darf keinen Lauf enthalten. Ein alter Lauf ohne Bindung wartet vor dem Versand auf die Weltauflösung. Die Vorschau bleibt flüchtig. PHP trifft keine Spielentscheidung.

## Journal

Je Konto, Profil und Welt liegt ein Datensatz in IndexedDB. Eine Schreibtransaktion ändert bestätigte Basis, geordnete Aktionen, lokalen Stand, eingefrorenes Sendepaket und getrennte Konflikte gemeinsam, auch über mehrere Tabs. Erst danach erscheinen Ergebnis und Effekte. Geändert wird ausschließlich über typisierte Aktionen. Ein Lauf trägt Kennung und Schritt, eine Speicherung muss den letzten Schritt nennen. Die Vorschau bleibt im Speicher.

Jedes akzeptierte Paket hinterlässt in `state.sync.packages` seine Revision und Paket-ID, `state.sync.generation` wechselt beim Zurücksetzen. Reicht der Platz von 262144 Bytes nicht, entfallen die ältesten Belege. Tabs koordinieren den Versand per Web Locks. Wo sie fehlen, senden alle dasselbe Paket unter Revisionsprüfung.

Nach Neustart, 409 oder unklarer Antwort steht zuerst GET. Reichen die Belege lückenlos bis zur Basis zurück, gilt ein enthaltenes Paket als Ganzes, alle übrigen Aktionen laufen der Reihe nach erneut gegen den Serverstand und dessen Release. Das gilt auch für jüngere Aktionen nach einer Bestätigung. Bei Lücken laufen nur Ort, Stufe und Kachelfreigaben erneut, weil sie sich gefahrlos wiederholen lassen. Andere Generation, fehlendes Release, verdrängter Lauf, belegtes Feld oder fehlendes Material trennen die Aktion samt Nachfolgern ab. Unabhängige gültige Aktionen laufen weiter. Abgetrennte Züge bleiben, bis der Spieler sie verwirft. Gehen nur Komfortangaben wie Ort, Versuchszähler oder benutzte Fassung verloren, erscheint kein Hinweis.

Zurücksetzen verlangt eine frisch bestätigte Online-Basis. Es leert Fortschritt, Lauf, Kacheln und den ganzen Weltfortschritt samt Quittungen. Release, Stufe, Versuchszähler und zuletzt benutzte Fassungen bleiben. Offene Aktionen enden erst mit dem Beleg des Servers.

## Verhalten im Betrieb

| Anlass | Verhalten |
|---|---|
| Netz weg | Züge bleiben im Journal, Anzeige „Auf diesem Gerät“. Ein Neustart der App braucht weiterhin Netz für Anmeldung und Inhalte. |
| Netz da, Fokus, nächster Zug | Offene Welten des aktiven Profils werden abgeglichen. Ohne offene Züge fragt der Fokus den Server nicht. |
| Neuladen | Erst das Journal, dann alle Serverstände, danach der Versand. |
| Abmelden, Profilwechsel | Der laufende Versand endet. Offene Züge bleiben auf dem Gerät und gehen nach der nächsten Anmeldung mit demselben Konto und Profil hinaus. |
| Gerät kann nicht speichern | Anzeige „Nicht gespeichert“, kein Ergebnisbildschirm, erneuter Versuch auf Knopfdruck. |
| Browserdaten gelöscht | Nicht gesendete Züge sind verloren. Browser dürfen den Speicher lange unbenutzter Seiten von sich aus leeren. |

Sitzungspuffer aus der Zeit davor wandern beim ersten Laden ins Journal und verschwinden erst danach. Ein Komplettstand gilt nur, wenn der Server noch auf derselben Revision steht, sonst wird er ein sichtbarer Konflikt.

## Folgen

Einzelne Quittungen oder Abschlüsse mit fremden Salden zu vereinigen könnte eine Auszahlung verlieren oder verdoppeln. Deshalb bleibt jede Buchung samt Beleg atomar. Nur unabhängige Kartenfreigaben desselben Stands sind vereinbar. Der Server verhindert veraltetes Überschreiben, die wirtschaftliche Prüfung bleibt beim Einzelspieler-Client. Die Auslieferungsreihenfolge steht im [Betriebshinweis](../../backend/README.md#spielstände-ab-m3).
