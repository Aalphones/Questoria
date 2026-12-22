# Phase 2 · Mein Profil statt Profilauswahl

## Kontext

[Kontrakt](README.md) · A/app.routes.ts, A/routing/{auth.guard,profile-chosen.guard}.ts, A/features/profile/, A/features/account/, A/features/auth/login.{ts,html}, A/services/{auth,profile,account,game-state}.service.ts, A/models/auth.types.ts, A/ui/hud/, `docs/conventions/{angular,typescript,css}.md`, `docs/design/README.md` (verbindliche Farben, Schriften, Abstände). Für „Mein Profil“ gibt es keinen Entwurf, der Aufbau steht unten.

## Umsetzung

### Auswahl entfernen

- [ ] `ProfileService`: hält ein Signal `profile` statt der Liste. `ensureLoaded()` übernimmt das eine Profil der Antwort und ruft `gameState.setActiveProfile(id)`. Ist im Browser noch ein anderes Profil gemerkt, setzt `setActiveProfile` den Spielzustand bereits zurück. `create`, `remove` und `select` entfallen.
- [ ] Wächter in `profile-loaded.guard.ts` umbenennen. Kein Umweg über `/profiles`. Bei Ladefehler auf eine Seite „Dein Spielstand konnte nicht geladen werden“ mit „Noch einmal versuchen“ und „Abmelden“, nie in eine Umleitungsschleife. Die Entwurfsvorschau bleibt unverändert.
- [ ] Route `/profiles` leitet auf `/` um, damit alte Lesezeichen funktionieren. Komponente, Vorlage und Stil der Auswahl löschen.
- [ ] Anmeldeseite: ein Feld „Name oder E-Mail“ (`autocomplete="username"`), Hinweis „Diese Anmeldung ist für Erwachsene …“ ersetzen durch „Passwort vergessen? Frag den Admin.“ Meldungen für gesperrt und zu viele Versuche.
- [ ] Prüfen, dass nach Abmelden und Anmelden eines anderen Nutzers auf demselben Gerät keine Spielstände, Statistiken oder offenen Züge des vorigen erscheinen oder übertragen werden. Offene Züge des vorigen bleiben für dessen nächste Anmeldung erhalten.

### Mein Profil

- [ ] Seite `/profile` (`features/profile/`), eine Spalte, höchstens 640 Pixel breit, Kopf „Mein Profil“ mit Rückweg zur Galaxie. Drei Karten untereinander:
  1. **Bild und Name:** großes rundes Bild, Anzeigename mit „Speichern“, Knopf „Bild ändern“. Darunter klein der Anmeldename mit Info-Knopf „Damit meldest du dich an. Ändern kann ihn nur der Admin.“
  2. **Anmeldung:** E-Mail (freiwillig) und Passwort ändern, jeweils mit aktuellem Passwort. Hinweis beim Passwort: „Auf anderen Geräten musst du dich danach neu anmelden.“
  3. **Verbundene Apps:** Inhalt der bisherigen Seite `/account` als Komponente. `/account` leitet auf `/profile` um, Links aus `CLIENTS.md` anpassen.
- [ ] `ui/avatar-picker/` als Dialog, auch für Phase 3: Raster der festen Bilder als Auswahlgruppe, Knopf „Eigenes Bild“ mit Dateiauswahl (auf dem Handy samt Kamera). Danach quadratischer Ausschnitt mit Verschieben und einem Schieberegler für die Größe, auch mit Tastatur bedienbar. Der Browser schneidet auf 512 × 512 zu und sendet PNG. Kann er das Format nicht lesen, etwa HEIC am PC, erscheint „Dieses Bild kann ich nicht öffnen. Nimm ein JPG oder PNG.“
- [ ] Acht neutrale Bilder mit dem Skill `krea2-bilder` erzeugen (Drache, Fuchs, Eule, Katze, Roboter, Astronautin, Pirat, Meerjungfrau), 512 × 512 PNG, einheitlicher Stil, Gesicht mittig. Ablage in `data/avatars/`, Liste im Frontend und Backend ergänzen. Jedes Bild ansehen, bevor es in die Liste kommt.
- [ ] Kopfleiste: Menü mit „Mein Profil“, für Betreiber „Nutzer“, „Abmelden“. „Profil wechseln“ und „Verbundene Apps“ entfallen, ebenso der Link im leeren Zustand der Galaxie, dort steht „Mein Profil“. Der Eintrag „Nutzer“ erscheint erst mit Phase 3.
- [ ] `docs/code-map.md`, `docs/glossary.md` (Nutzer, Profil) und `docs/PROJECT.md` Zeile zur Nutzerverwaltung nachziehen.

## Abnahmekriterien

- [ ] Anmelden führt ohne Zwischenseite in die Galaxie, auch nach Neuladen und mit altem Lesezeichen auf `/profiles`. Bestehender Spielstand ist da.
- [ ] Name, festes Bild und eigenes Foto ändern sich sofort auch in der Kopfleiste. Ein Hochformatfoto vom Handy steht richtig herum.
- [ ] Zwei Nutzer nacheinander am selben Gerät sehen je nur ihren Stand.
- [ ] Bedienbar mit Tastatur, bei 360 Pixel Breite und mit reduzierter Bewegung. `npm run lint` und `npm run build` sind grün.

## Report-Back
