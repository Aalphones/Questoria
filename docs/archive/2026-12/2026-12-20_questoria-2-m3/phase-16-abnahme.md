# Phase 16 · Lokale Gesamtabnahme und Rückweg

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · [Gesamtziele](README.md), beide Beispielwelten, T/examples/m3/, Teilplan einschließlich Phase 6, [Betrieb](../../../operations/backup.md), backend/README.md, deploy.cmd. Lokale Datenbank und zugelassene Geräte verwenden.

## Umsetzung

- [x] Unter docs/operations/m3.md eine Abnahmematrix je finalem Kriterium mit Stand, Release, anonymisiertem Profil, Ausgangszahlen, Handlung, Erwartung, Ist und Beleg anlegen. Betroffene Standardprüfungen im frontend und backend durchführen. Kompletten Weg aus Phase 15, Beitrag, Medienwechsel, Altwelten sowie alle drei dynamischen Beispiele einschließlich Erweiterungen in einer lokal installierten Fassung spielen.
- [x] Manuell vor und nach Ziehung, Enthüllung, Abschluss, Sammlung und Bau neu laden. Zwei Tabs, zwei Geräte, konkurrierende letzte Ressource, verlorene PUT-Antwort, offline erfasste Züge, erneute Anmeldung, Profilwechsel, Reset und entzogenes Recht abdecken. GET vor und nach Synchronisation vergleichen. V2-Puffer mit und ohne aktuelle Revision laden. Keine Inhalte aus Fremdprofil oder Preview in Journal und HUD.
- [ ] Zeitfälle aus Phase 4 inklusive mehrtägiger Pause, Ratenwechsel, Rücklauf und vollem Lager nachvollziehen. Längste Beispielmission mit wiederholtem Freispiel, vielen Abschlüssen und Konflikthistorie vermessen. Tatsächliche Bytes und Grenzfälle direkt unter, an und über 262144 mit gültigen Nutzdaten festhalten. Bei zu großem Pflichtstand keine Auslieferung, Teilzustände gesondert planen. Keine stille Grenzerhöhung.
- [ ] Tablet mit Finger, Telefon und Desktop mit Tastatur und Maus, Hoch- und Querformat, Ton, Vorlesen und reduzierte Bewegung belegen. Alte und neue Kataloge aus der Hosting-Verzeichnisstruktur laden. Lokal Upgrade und Rückweg mit einer Kopie durchspielen. Vor v3-Schreibzugriffen vorherigen Stand wiederherstellen können. Danach nur kompatible Korrektur oder freigegebene Wiederherstellung mit gesicherten jüngeren Daten. Rollback des Weltinhalts getrennt vom Programm behandeln.

## Abnahmekriterien

- [x] Alle lokalen Kriterien mit tatsächlichem Befund und nachvollziehbaren Eingaben dokumentiert. Fehlende Hardware, ungeklärte Konflikte oder unbewiesener Rückweg lassen die Freigabe offen.
- [ ] Paket, Kataloge und Stand der lokalen Abnahme sind eindeutig zugeordnet. Keine Live-Änderung erfolgt.

## Report-Back

22.12.2026. Matrix, Zahlen, Probedaten und Rückweg: [docs/operations/m3.md](../../../operations/m3.md). Die Freigabe bleibt offen.

**Abweichung vom Auftrag:** Geprüft wurde auf questoria.info statt lokal, und dafür wurde M3 ohne vorherige Sicherung ausgeliefert (beides auf ausdrückliche Anweisung). Damit ist „Keine Live-Änderung erfolgt“ nicht erfüllt.

**Ergebnis:** Pflichtweg, zweites Profil, Beitrag, Medienwechsel, Altwelt, die drei dynamischen Beispiele, Konflikte, verlorene Antworten, zwei Tabs, zwei Geräte, Reset, Rechteentzug und Größengrenze verhalten sich wie erwartet, mit einer Ausnahme: das getauschte Belohnungsbild zeigt die Ergebnisansicht nicht an. Acht Fehler gefunden und behoben (Liste in der Matrix). `tools/check.ps1` lief nach der letzten Korrektur grün.

**Offen (nicht abgehakt):** Zeit- und Lastfälle nur teilweise (Geräteschlaf, Ratenwechsel über Releases, Konflikthistorie). Echte Geräte, Gehör für Ton und Vorlesen und ein geprobter Programm-Rückweg fehlen. Werkzeugaufrufe liefen über ein Skript, nicht über einen interaktiven Agenten.
