# ADR-035 — Ergebnis und Vergabe je Missionslauf

**Datum** 21.12.2026 · angenommen · ergänzt [ADR-034](034-spielstand-und-konflikte.md)

## Entscheidung

Der Browser zählt je Profil, Welt und Episode die Versuche. Ein einziger Journalzug speichert den Start mit Lauf-ID, Release, Länge der Eventliste und dem aus Profil, Episode und Versuch abgeleiteten Seed. Erst dann erscheint das erste Event. Beim Fortsetzen bleibt auch Position null erhalten. Ein alter Lauf erhält seine fehlenden Angaben beim ersten Einstieg. Ein ausdrücklicher Neustart ersetzt ihn in einem Zug. Ein Abbruch verwirft alle Vormerkungen.

Jede Eventinstanz bindet ihre Rückmeldung an den angezeigten Schritt. Die Speicherung vergleicht Lauf-ID, Schrittzähler und die ID der letzten schreibenden Aktion als `stepRevision`. Zwei Geräte können denselben Zähler erreichen, aber verschiedene Antworten gegeben haben. Die zusätzliche Kennung verhindert, dass nach einer Kollision der zweite Verlauf am ersten weiterrechnet. Pool-Fassungen gelangen zusammen mit dem abgeschlossenen Schritt in die Meidungsliste. Ein erneutes Öffnen der laufenden Aufgabe verdrängt die eigene Ziehung sonst trotz identischem Seed.

`mission-result.ts` sammelt je Schritt und Runde ab Index null Treffer, Fehlversuche und gesammelte Mengen. `correct` verlangt bei den bisherigen Aufgaben eine richtige erste Antwort, weil alle nach beliebig vielen Versuchen lösbar sind. Reine Bestätigungen haben keinen Wahrheitswert und bringen keine Sterne. `elapsedMs` summiert die Zeit vom gesicherten Einstieg bis zur Rückmeldung für jeden gespielten Schritt. Eine Unterbrechung vor der Rückmeldung verwirft die Zeit des unfertigen Schritts. Die Statistik behält separat ihren gedeckelten Abstand zwischen Ereignissen. Bei alten Läufen ohne Zeitmessung bleibt die Dauer unbekannt. Alle Pflichtziele müssen erfüllt sein. Ohne Ziele genügt das Ende der Episode.

`reward.rules.ts` verarbeitet den bestehenden Journalzug `mission_completed` ausschließlich am gespeicherten Ende im gebundenen Release. Fehlt ein Ziel, endet der Versuch mit einer Begründung und ohne Vergabe. Ein fehlendes Paket verhindert die gesamte Buchung. Erfolg schreibt Beststerne, Mission, Freigaben, Konten, Sammlungen und Quittung und entfernt den Lauf in derselben Änderung. Die Anzeige erhält die tatsächlichen Zuwächse erst nach lokaler Speicherung. Die Synchronisation folgt [ADR-034](034-spielstand-und-konflikte.md).

Pro Welt und Episode gilt schon der frühere Fortschritt als Erstabschluss, auch über Releasegrenzen. Nur der erste Erfolg gibt das Erstpaket, weitere Erfolge nur das Wiederholungspaket. Runden reservieren Paket-IDs je Lauf, Stelle und Runde. Weltweit innerhalb des Profils steht jede Karten-ID nur einmal in `worldProgress.cards`, auch wenn ein Legacy-Event und ein Paket dieselbe Karte nennen. Mit dem Lauf entfallen die einzelnen Vormerkungen. Mission und Abschlussquittung bleiben erhalten und die Paket-ID belegt die gemeinsame Speicherung.

## Vertrauensgrenze

PHP prüft Zugriff, Release, Speicherformat und Revision. Der Browser wertet Spielregeln aus. Das schützt vor versehentlicher Mehrfachvergabe im normalen Spiel, Spieler mit verändertem Client können ihren eigenen Spielstand beeinflussen. Die Statistik erhält dieselbe Lauf-ID getrennt. Ihre Übermittlung, Wiederholung oder ihr Ausfall hat keinen Einfluss auf die Vergabe.
