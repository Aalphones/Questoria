# ADR-031 — Spielstände tragen eine Serverrevision und werden per Vergleich-und-Tausch geschrieben

**Datum:** 15.12.2026 · **Status:** angenommen

**Vorgänger:** ergänzt [ADR-009](009-spielstand-aufteilung.md) (Aufteilung des Spielstands, `PUT` ersetzt vollständig, Puffer im Frontend) und [ADR-020](020-freischaltung-abgeleitet-und-persistiert.md) (Freischaltung als Hochwassermarke). Löst den Befund aus Phase 1 von M0 auf (Fortsetzen nach Neuladen fragt die Lernstufe erneut ab). Quelle: Masterplan §§ 6.1, 6.3.

## Kontext

Heute schreibt `SavegameService` den gesamten Weltzustand sofort per `PUT`, der Server ersetzt ihn ohne Prüfung. Spielt dasselbe Profil auf zwei Geräten oder kommen zwei Anfragen in vertauschter Reihenfolge an, überschreibt der ältere Stand still den neueren. Mit Basis und Wirtschaft je Welt (ADR-026) wird dieser Verlust teurer: Ressourcen, Gebäude und Belohnungs-Quittungen dürfen weder doppelt noch verloren sein.

Phase 1 von M0 hat außerdem gezeigt: Die gewählte Lernstufe liegt zweimal — im Profil (`selected_level`, `PATCH /api/profiles/{id}`) und im Spielstand (`settings.difficultyLevel`) —, der Kartenwächter `difficulty-chosen.guard.ts` liest aber nur den flüchtigen Wert aus `GameStateService`. Nach Neuladen oder auf einem zweiten Gerät muss die Stufe neu gewählt werden.

Alte Spielstände haben keinen Bestandsschutz (ADR-026).

## Betrachtete Optionen

1. **Letzter Schreiber gewinnt (heutiger Stand).** Einfach, aber verliert Fortschritt bei zwei Geräten, Netzabbrüchen und vertauschten Anfragen. Verworfen.
2. **Zusammenführen auf dem Server.** Der Server müsste die Form des Spielstands und die Spielregeln kennen — genau das verbietet Critical Rule 8, und jede Regeländerung zöge Backend-Code nach sich. Verworfen.
3. **Serverrevision je Profil und Welt, Schreiben nur mit erwarteter Revision, Konflikt wird gemeldet.** Gewählt.

## Entscheidung

**Eine Revision je Profil und Welt.** Jeder Spielstand trägt eine Revisionsnummer, die der Server bei jedem erfolgreichen Schreiben erhöht. Der Client schickt beim Schreiben die Revision mit, auf der seine Änderung beruht. Stimmt sie nicht mit der gespeicherten überein, schreibt der Server nichts und meldet einen Konflikt mit der aktuellen Revision (Vergleich-und-Tausch).

**Höchstens ein Schreibvorgang unterwegs** je Profil und Welt. Änderungen, die währenddessen entstehen, sammelt der Client und schickt sie nach der Antwort gebündelt. Gespeichert wird bei Ereignissen (Missionsabschluss, Bau, Freischaltung, Rückkehr zur Karte), nie pro Bild.

**Konflikt wird gemeldet statt überschrieben.** Der Client lädt den Serverstand. Teile, die nur wachsen — Freischaltungen nach ADR-020, abgeschlossene Missionen, erworbene Baupläne und Medaillen mit Mengen-Semantik —, darf er mit seinem lokalen Stand vereinigen und erneut schreiben. Für alles andere bekommt der Spieler einen Hinweis und spielt mit dem Serverstand weiter; nichts wird blind überschrieben. Der Offline-Puffer aus ADR-009 merkt sich die Basisrevision jedes offenen Eintrags und folgt beim Nachreichen derselben Regel.

**Welt-Fortschritt ist ein eigener versionierter Teilzustand** (`worldProgress`, Masterplan § 6.1): gebundener Release, Basis, Ressourcen, Baupläne, Gegenstände, Medaillen, abgeschlossene Missionen, Produktionsstand und Belohnungs-Quittungen. Er hat ein eigenes `version`-Feld, damit sich sein Format unabhängig vom Rest ändern kann. Gespeichert werden nur IDs und Änderungen, keine Grafik- oder Content-Daten.

**Fortsetzen kommt aus dem Spielstand.** Was zum Fortsetzen nötig ist — Welt, gewählte Herausforderungs- bzw. Lernstufe, letzter Ort —, steht im Spielstand und wird beim Einstieg daraus wiederhergestellt, bevor ein Wächter entscheidet. Stufe und letzter Ort stehen im Spielstand der jeweiligen Welt; die zuletzt gespielte Welt ist die mit dem jüngsten Spielstand des Profils. Die Profilfelder `selected_theme` und `selected_level` sind dafür nicht mehr die Quelle. Ein flüchtiger Wert im Frontend ist nie die einzige Stelle einer Auswahl, die ein Neuladen überleben muss.

**Neues Speicherformat ohne Altlast.** Das neue Format bekommt eine neue `version` im Block; alte Spielstände (Version 1) werden beim Umstieg verworfen statt umgeschrieben. Die Prüfung aus ADR-009 bleibt: eine unbekannte Version lehnt der Server mit `422` ab.

## Konsequenzen

- Die Spielstand-Schnittstelle bekommt ein Revisionsfeld und eine Konflikt-Antwort; neue Routen entstehen dafür nicht. Das Backend sieht weiterhin nur Text plus Revision und wertet nichts aus (ADR-009 bleibt).
- Belohnungen werden genau einmal gutgeschrieben: Quittung, Missionsstatus und Belohnung landen im selben Schreibvorgang (Masterplan § 6.3). Die heutige `EpisodeRun.runId` wird pro Instanz neu erzeugt und taugt nicht ungeprüft als Auszahlungs-ID.
- Zu prüfen beim Bau: langsame und vertauschte Anfragen, Netzverlust, Tabwechsel, Neuladen, Gerätewechsel. Im privaten Profil ohne automatisierte Tests geschieht das als Prüfliste am Gerät.
- Kein Anti-Cheat-Versprechen: das Spiel rechnet weiter im Client, der Server schützt Revisionen und Integrität der Speicherung.
- Größenbudget 256 KiB je Spielstand gilt weiter; wächst `worldProgress` darüber, wird er in eigene Teilzustände geteilt statt die Grenze anzuheben.
- **Rückweg:** Die Revision ist ein zusätzliches Feld. Wird der Vergleich abgeschaltet, gilt wieder „letzter Schreiber gewinnt“ nach ADR-009 — vertretbar nur ohne Basis und Wirtschaft und mit einem Gerät je Profil.
