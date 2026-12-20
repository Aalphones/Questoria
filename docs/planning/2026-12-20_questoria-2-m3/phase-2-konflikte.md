# Phase 2 · Offene Aktionen und Konflikte

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · ADR-034, A/services/{savegame,progress,run-store,game-state}.service.ts und A/ui/hud/. SavegameService bündelt bereits per sending und flush. resolveConflict und mergeSets vereinigen derzeit Quittungen und Abschlüsse ohne Ressourcensaldo. Das ist bei wirtschaftlichen Änderungen unzulässig.

## Umsetzung

- [ ] Die Umstellung erfolgt neben dem vorhandenen Speicherweg. Zuerst Codec und Journal aktivieren, dann alle Aufrufer einschließlich visit und resetTheme umziehen. Erst nach Abgleich der Schreibstellen den alten Konfliktpfad in eigenem Commit entfernen. Alte unbestätigte Komplettstände ohne rekonstruierbare Aktionen nie automatisch über neue Serverdaten legen.
- [ ] In A/services/save-journal.ts pro Konto, Profil und Welt ein IndexedDB-Journal mit bestätigter Basis, geordneten offenen Aktionen, eingefrorenem Sendepaket und getrennten Konflikten anlegen. Ein lokaler Schreibvorgang für Zustand und Journal. Gleichzeitige Tabs über dieselbe readwrite-Transaktion koordinieren. Vor Netzversand Sendepaket mit unveränderlicher ID festhalten. Pro Schlüssel nur ein aktiver Sender über Web Locks, bei fehlender Unterstützung exakt dasselbe gespeicherte Paket über CAS absichern. Sessionwechsel beendet Arbeiten des alten Scopes. Vorschau nur flüchtig.
- [ ] In A/services/world-actions.ts dispatch und reduce bereitstellen. Bestehende Aufrufer von save auf typisierte Aktionen für Position, Stufe, Varianten, Karten, Lauf und Fortschritt umziehen. Änderungen an demselben Lauf verlangen die erwartete Schrittversion. Nur unabhängige Kartenfreigaben desselben Stands vereinigen. Reset nur online auf bestätigter Basis mit eigener Generation, vorab Folgen erklären und bestätigen. Er leert auch Produktion, Quittungen und laufende Aktionen. Alte Generation nie nachspielen.
- [ ] In push und ensureLoaded bei 409, verlorener Antwort oder Neustart zuerst GET. Jede akzeptierte Revision speichert eine kompakte Folge aus Revision und Paket-ID in state.sync. Je Paket alle enthaltenen Änderungen atomar. Reicht die lückenlose Folge bis zur Basis zurück, erkannte Pakete bestätigen, sonst fehlende Aktionen in Reihenfolge erneut gegen den Serverstand auswerten. Folge bei Platzbedarf von vorne kürzen. Außerhalb belegbarer Historie nie automatisch nachzahlen. Auch nach erfolgreichem PUT jüngere offene Aktionen auf die Antwort aufsetzen.
- [ ] Bei anderer Generation, fehlendem Release, verdrängtem Lauf oder ungenügendem Bestand Aktion samt abhängigen Nachfolgern lokal getrennt aufbewahren. Unabhängige gültige Aktionen weiterverarbeiten. HUD zeigt „Gespeichert“, „Auf diesem Gerät“, „Konflikt ansehen“ mit betroffenen Zügen, Grund und aktuellem Stand. Erneut synchronisieren nur bei unklarem Transport. Verwerfen mit Bestätigung. Bei Speicherfehler keine Erfolgsmeldung. Legacy-Puffer erst nach erfolgreicher Übernahme entfernen. Offline, Fokus, Reload und Logout dokumentieren.

## Abnahmekriterien

- [ ] Zwei unabhängige Bauten auf freien Feldern bleiben bei ausreichendem Guthaben erhalten. Konkurrierende Ausgaben des letzten Materials erzeugen eine Buchung und einen sichtbaren Konflikt.
- [ ] Ein verlorenes Antwortpaket, danach eine fremde Änderung und Reload führen weder zur zweiten Zahlung noch zu einer allein übernommenen Quittung. Fehlende Historie und lokales Speicherlimit sind sichtbare Zustände.

## Report-Back
