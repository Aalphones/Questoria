# Phase 2 · Offene Aktionen und Konflikte

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · ADR-034, A/services/{savegame,progress,run-store,game-state}.service.ts und A/ui/hud/. SavegameService bündelt bereits per sending und flush. resolveConflict und mergeSets vereinigen derzeit Quittungen und Abschlüsse ohne Ressourcensaldo. Das ist bei wirtschaftlichen Änderungen unzulässig.

## Umsetzung

- [x] Die Umstellung erfolgt neben dem vorhandenen Speicherweg. Zuerst Codec und Journal aktivieren, dann alle Aufrufer einschließlich visit und resetTheme umziehen. Erst nach Abgleich der Schreibstellen den alten Konfliktpfad in eigenem Commit entfernen. Alte unbestätigte Komplettstände ohne rekonstruierbare Aktionen nie automatisch über neue Serverdaten legen.
- [x] In A/services/save-journal.ts pro Konto, Profil und Welt ein IndexedDB-Journal mit bestätigter Basis, geordneten offenen Aktionen, eingefrorenem Sendepaket und getrennten Konflikten anlegen. Ein lokaler Schreibvorgang für Zustand und Journal. Gleichzeitige Tabs über dieselbe readwrite-Transaktion koordinieren. Vor Netzversand Sendepaket mit unveränderlicher ID festhalten. Pro Schlüssel nur ein aktiver Sender über Web Locks, bei fehlender Unterstützung exakt dasselbe gespeicherte Paket über CAS absichern. Sessionwechsel beendet Arbeiten des alten Scopes. Vorschau nur flüchtig.
- [x] In A/services/world-actions.ts dispatch und reduce bereitstellen. Bestehende Aufrufer von save auf typisierte Aktionen für Position, Stufe, Varianten, Karten, Lauf und Fortschritt umziehen. Änderungen an demselben Lauf verlangen die erwartete Schrittversion. Nur unabhängige Kartenfreigaben desselben Stands vereinigen. Reset nur online auf bestätigter Basis mit eigener Generation, vorab Folgen erklären und bestätigen. Er leert auch Produktion, Quittungen und laufende Aktionen. Alte Generation nie nachspielen.
- [x] In push und ensureLoaded bei 409, verlorener Antwort oder Neustart zuerst GET. Jede akzeptierte Revision speichert eine kompakte Folge aus Revision und Paket-ID in state.sync. Je Paket alle enthaltenen Änderungen atomar. Reicht die lückenlose Folge bis zur Basis zurück, erkannte Pakete bestätigen, sonst fehlende Aktionen in Reihenfolge erneut gegen den Serverstand auswerten. Folge bei Platzbedarf von vorne kürzen. Außerhalb belegbarer Historie nie automatisch nachzahlen. Auch nach erfolgreichem PUT jüngere offene Aktionen auf die Antwort aufsetzen.
- [x] Bei anderer Generation, fehlendem Release, verdrängtem Lauf oder ungenügendem Bestand Aktion samt abhängigen Nachfolgern lokal getrennt aufbewahren. Unabhängige gültige Aktionen weiterverarbeiten. HUD zeigt „Gespeichert“, „Auf diesem Gerät“, „Konflikt ansehen“ mit betroffenen Zügen, Grund und aktuellem Stand. Erneut synchronisieren nur bei unklarem Transport. Verwerfen mit Bestätigung. Bei Speicherfehler keine Erfolgsmeldung. Legacy-Puffer erst nach erfolgreicher Übernahme entfernen. Offline, Fokus, Reload und Logout dokumentieren.

## Abnahmekriterien

- [x] Zwei unabhängige Bauten auf freien Feldern bleiben bei ausreichendem Guthaben erhalten. Konkurrierende Ausgaben des letzten Materials erzeugen eine Buchung und einen sichtbaren Konflikt.
- [x] Ein verlorenes Antwortpaket, danach eine fremde Änderung und Reload führen weder zur zweiten Zahlung noch zu einer allein übernommenen Quittung. Fehlende Historie und lokales Speicherlimit sind sichtbare Zustände.

## Report-Back

Lokal am 21.12.2026 geprüft. Kein Push, kein Deploy, keine Verbindung zum Betrieb.

**Regeln ohne Browser.** Die reinen Funktionen `append`, `freeze`, `confirm`, `reconcile` und `replay` liefen in Node gegen einen nachgebildeten Server mit Revisionsvergleich. Hütte kostet 5 Holz, beide Geräte starten auf Revision 1.

| Eingabe | Beobachtung |
|---|---|
| 10 Holz, Gerät A baut auf Feld 0, Gerät B danach auf Feld 1 | Beide Bauten auf dem Server, 0 Holz, Revision 3, kein Konflikt. |
| 5 Holz, beide bauen auf verschiedenen Feldern | Ein Bau, 0 Holz, bei B ein Konflikt wegen fehlenden Materials, B zeigt den Serverstand. |
| 15 Holz, 1 Stein, A baut Turm, B baut Turm und danach eine Hütte | Turm von B getrennt, Hütte gilt, 5 Holz. |
| 20 Holz, Antwort auf Bau A verloren, A baut A2, B baut dazwischen, Neustart von A | Paket A anhand des Belegs bestätigt, A2 nachgeholt, 5 Holz, kein Konflikt. |
| Missionsabschluss mit verlorener Antwort und fremdem Bau | Zwei Sterne, eine Quittung, kein Lauf, kein Konflikt. |
| Belege der Basis auf dem Server gekürzt | Bau als Konflikt „Historie“, nicht nachgezahlt, Kachelfreigabe vereinigt. |
| 7000 Belege | Auf 261914 Bytes gekürzt, 5686 jüngste Belege bleiben. Zug über der Grenze abgewiesen. |

**Browser.** Produktionsbuild in Chrome headless gegen eine nachgebildete Spieler-API mit derselben Revisionsprüfung und der Miniwelt aus `tools/m0/fixtures`, zwei getrennte Browserkontexte als Geräte.

| Eingabe | Beobachtung |
|---|---|
| Mission mit drei Aufgaben, zweimal neu geladen und fortgesetzt | Derselbe Lauf, eine Quittung, eine Statistikmeldung, lückenlose Belege. |
| PUT angenommen, Antwort verloren, fremder Kartenbesuch, Neuladen | Paket bestätigt, nichts offen, kein Konflikt, danach normal abgeschlossen. |
| A spielt offline zwei Schritte, B beginnt eine andere Mission | A zeigt „Konflikt ansehen“ mit Mission und Grund, der Lauf von B bleibt. Verwerfen erst nach zweiter Bestätigung. |
| Zwei Tabs im selben Lauf | Der ältere Tab stoppt mit Hinweis, Schritt 2 bleibt. Offener Abschluss in beiden Tabs ergibt ein PUT. |
| Zwei Tabs ohne Web Locks | Beide senden dasselbe Paket, einmal angenommen, einmal 409, eine Buchung. |
| Zurücksetzen offline, online und mit verlorener Antwort | Offline ohne Änderung abgelehnt. Online leer mit neuer Generation. Der offene Zug des anderen Geräts wird Konflikt. |
| Schreibfehler in IndexedDB beim Abschluss | „Nicht gespeichert“, kein Ergebnisbildschirm und keine Statistik, nach Wiederholung beides. |
| Gekürzte Historie, verschwundenes Release, alter Sitzungspuffer, Abmelden mit offenem Zug, Entwurfsvorschau | Jeweils wie in [ADR-034](../../../decisions/034-spielstand-und-konflikte.md) beschrieben. Vorschau ohne PUT und ohne Datenbank. |

Der echte `SavegameValidator` nahm einen Zustand mit `sync` an und gab ihn unverändert weiter. TypeScript ohne Ausgabe, Lint und Produktionsbuild erfolgreich, der Build meldet weiterhin Größenwarnungen für Stylesheets.

**Offen.** Der Browser lief gegen eine nachgebildete API, nicht gegen PHP mit MySQL. Echte Touchgeräte und Safari sind nicht geprüft. Beides gehört zu Phase 16.

**Abweichungen.** Der Bau ist nur als kleinster Zug mit Kosten und freiem Feld enthalten, weil die Abnahme ihn braucht. Im Spiel ist er bis zum Katalog nicht erreichbar. Ein fortgesetzter Lauf bleibt jetzt gespeichert, vorher verschwand er bis zum nächsten Schritt. Codec, Journal und Aufrufer liegen in einem Commit, weil das neue Laufformat die Aufrufer unmittelbar betrifft. Der alte Weg entfiel danach in einem eigenen.
