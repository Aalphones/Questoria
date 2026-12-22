# Nutzerverwaltung

Stand 22.12.2026, freigegeben. Start nach dem [Probestück](../2026-12-22_probestueck/README.md) und dem Abschluss von [M3](../2026-12-20_questoria-2-m3/README.md), vor den [neuen Spielmodi](../2026-12-22_neue-spielmodi/README.md), dem [Nachtatelier](../2026-12-22_nachtatelier-kapitel-1/README.md) und den [persönlichen Aufgaben](../2026-12-22_persoenliche-aufgaben/README.md).

Ziel: Ein Nutzer ist ein Spieler. Die Profilauswahl entfällt. Der Betreiber legt Nutzer mit Passwort in der Oberfläche an und verwaltet sie. Jeder Nutzer bearbeitet sein eigenes Profil samt Bild und Passwort. Der Betreiber sieht und spielt außerdem alle veröffentlichten Welten, auch private anderer Nutzer.

| Nr. | Phase | Komplexität | Stand |
|---|---|---|---|
| 1 | [Konten, Anmeldung und Verwaltung im Backend](phase-1-konten.md) | heikel | pending |
| 2 | [Mein Profil statt Profilauswahl](phase-2-profil.md) | standard | pending |
| 3 | [Seite „Nutzer“ für den Betreiber](phase-3-nutzer.md) | standard | pending |
| 4 | [Auslieferung auf questoria.info](phase-4-betrieb.md) | standard | pending |

Jede Phase liest diese Datei, die eigene Phase, offene [Befunde](FINDINGS.md), [AGENTS.md](../../../AGENTS.md) und die dort genannten Konventionen. B steht für `backend/src/`, A für `frontend/src/app/`.

## Kontrakt

### Modell

`users` ist der Nutzer, `player_profiles` bleibt als interne Zeile mit Anzeigename und Bild, genau eine je Nutzer. Spielstände, Statistik und Erfolge hängen unverändert an deren Nummer. Die Tabelle wird nicht aufgelöst, das brächte nur Risiko für Spielstände.

Betreiber ist, wer in `OPERATOR_USER_IDS` steht (`Scopes::isOperator`). Die Spalte `users.role` steuert nichts und bleibt unberührt.

### Weltzugriff des Betreibers

Auftrag vom 22.12.2026: Der Admin sieht alles, ohne dass ihm jemand eine Welt teilt. Bisher war das bewusst nicht so ([Moderation](../../operations/moderation.md): „Das Betreiberrecht gibt kein zusätzliches Spielrecht“). Für Betreiber entfallen beim Spielen und Lesen veröffentlichter Welten die Prüfungen auf Besitz, Freigabe und Community. Release und Status werden weiter geprüft. Im Katalog tragen Welten, die nur dadurch sichtbar sind, `relation: 'operator'`. Der Zugriff wird über `Scopes::isOperator` je Anfrage bestimmt und nie als Freigabe gespeichert. Schreibende Vorgänge, fremde Entwürfe, privater Kanon und Freigaben bleiben beim Eigentümer.

### Datenbank

Eine Migration mit der nächsten freien Nummer:

- `users.email` wird nullbar, damit Kinder keine Adresse brauchen.
- `users.blocked_at` DATETIME null, `users.sessions_from` INT UNSIGNED, Vorgabe 0 (Unix-Zeit, ab der Sitzungen gelten).
- `login_failures`: `key_hash` CHAR(64) PK, `window_start` DATETIME, `failures` INT.

### Routen

Alle verlangen eine Sitzung. `/api/admin/*` antwortet Nichtbetreibern mit 404.

| Route | Eingabe | Antwort |
|---|---|---|
| `POST /api/auth/login` | `login` (Anmeldename oder E-Mail; `email` bleibt als alter Feldname gültig), `password` | `{user}`, 401 falsch, 403 gesperrt, 429 zu viele Versuche |
| `GET /api/auth/me` | – | `{user: {id, username, email, is_admin}}` |
| `GET /api/profiles` | – | `{profiles: [<genau eines>]}`, fehlt die Zeile, wird sie angelegt |
| `PATCH /api/profiles/{id}` | wie heute, `avatar` nur aus der festen Auswahl | `{profile}` |
| `PUT /api/profiles/{id}/avatar` | Rohdaten PNG, JPEG oder WebP bis 2 MB | `{profile}` mit neuem `avatar` |
| `PATCH /api/account` | `email` oder `null`, `current_password` | `{user}` |
| `PUT /api/account/password` | `current_password`, `new_password` | 204, neues Sitzungs-Cookie, andere Geräte abgemeldet |
| `GET /api/admin/users` | – | `{users: [{id, profile_id, username, email, display_name, avatar, is_admin, blocked, created_at, last_login}]}` |
| `POST /api/admin/users` | `username`, `password`, `display_name?`, `email?` | 201 `{user}`, 409 vergeben |
| `PATCH /api/admin/users/{id}` | `username?`, `display_name?`, `email?`, `avatar?`, `blocked?` | `{user}` |
| `PUT /api/admin/users/{id}/password` | `new_password` | 204 |
| `DELETE /api/admin/users/{id}` | – | 204, 409 wenn der Nutzer eigene Welten, Entwürfe, Beiträge, Medien, Aufträge oder Meldungen hat |

`POST /api/profiles` und `DELETE /api/profiles/{id}` entfallen.

## Finale Abnahmekriterien

- [ ] Nach der Anmeldung landet jeder Nutzer direkt in der Galaxie. Eine Profilauswahl gibt es nirgends mehr.
- [ ] Der Betreiber legt in der Oberfläche einen Nutzer mit Name und Passwort an, ohne E-Mail. Dieser meldet sich sofort damit an.
- [ ] Der Betreiber ändert Name und Bild, setzt ein Passwort neu, sperrt, entsperrt und löscht. Ein gesperrter Nutzer ist auf allen Geräten und in allen verbundenen Apps sofort draußen.
- [ ] Jeder Nutzer ändert Anzeigename, Bild, E-Mail und Passwort selbst. Ein eigenes Foto wird hochgeladen und zugeschnitten.
- [ ] Ein normaler Nutzer sieht die Seite „Nutzer“ nicht und erhält auf deren Adressen 404.
- [ ] Der Betreiber sieht in der Galaxie ohne Freigabe jede veröffentlichte Welt, erkennt fremde private als solche und kann sie spielen. Für normale Nutzer ändert sich nichts.
- [ ] Saschas bestehender Nutzer behält Spielstand, Bild, Welten und verbundene Apps.

## Unsicherste Stellen

- 🟡 **Nutzer mit mehreren Profilen.** Nur ein Profil bleibt sichtbar. Auf dem Screenshot vom 22.12.2026 hat Saschas Konto genau eines, weitere Konten sind ungeprüft. Phase 4 zählt vor dem Deploy und fragt nach, statt etwas zu löschen.
- 🟡 **Fehlendes Profilbild auf dem Server.** Ursache ungeklärt: kein Bild am Profil oder Bilder nicht hochgeladen. Phase 4 prüft beides.
- 🟡 **Gemeinsames Tablet.** Wer wechselt, muss sich ab- und anmelden. Die Sitzung hält 30 Tage.

## Von mir gesetzt

- Anmelden mit Anmeldename oder E-Mail, E-Mail ist freiwillig. Kinder brauchen keine Adresse.
- Kein Mailversand, kein „Passwort vergessen“. Der Betreiber setzt ein neues Passwort.
- Passwort mindestens 8 Zeichen wie bisher. Nach 10 Fehlversuchen je Name und Anschluss 15 Minuten Pause.
- Der Anmeldename ist nur durch den Betreiber änderbar, weil Teilen von Welten ihn verwendet.
- Betreiber können sich selbst und andere Betreiber weder sperren noch löschen.
- Eigene Profilbilder sehen nur der Nutzer selbst und der Betreiber.
- „Alles sehen“ heißt: veröffentlichte Welten aller Nutzer ansehen und spielen, auch gesperrte. Unveröffentlichte Entwürfe sind nicht enthalten. Sollen sie dazu, braucht es eine eigene Leseansicht.
- Zu den vier vorhandenen Bildern kommen acht neutrale dazu.

## Erwogene Alternative

`player_profiles` auflösen und alles an `users` hängen. Das Modell wäre sauberer, aber jeder Spielstand, jede Statistik und jede offline wartende Änderung müsste umgeschrieben werden. Der Nutzen für Spieler ist null.

## Summary

## Files touched

## Commits

## Deviations from plan

## Follow-ups
