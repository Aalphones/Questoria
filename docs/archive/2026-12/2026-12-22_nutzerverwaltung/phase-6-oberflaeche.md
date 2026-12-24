# Phase 6 · Seiten „Spielkonzepte“ und „Designregeln“

## Kontext

[Kontrakt](README.md) (Browser-Routen) · A/app.routes.ts, A/features/profile/ aus Phase 2 und A/features der Seite „Nutzer“ aus Phase 3 als Muster, A/ui/hud/, A/services/auth.service.ts (`is_admin`), `docs/conventions/{angular,typescript,css,linting}.md`, `docs/design/README.md`. Kein Entwurf, der Aufbau steht unten. Saschas Urteil zu überladenen Bildschirmen ([Feedback](../../../planning/2026-12-22_oberflaeche-neu/FEEDBACK.md)) gilt: eine Hauptsache je Ansicht, keine Kopfleisten-Sammlung, Erklärung als kurzer Satz am Ort.

## Umsetzung

- [x] Abhängigkeit `marked` (Lizenz beim Einbau prüfen). `A/ui/markdown-view/`: Ausgabe über `[innerHTML]` mit Angulars Bereinigung, nie `bypassSecurityTrust*`. Eingebettetes HTML wird als Text gezeigt, Bilder aus Markdown werden zu Links, damit kein Aufruf nach außen entsteht.
- [x] `/concepts`: Liste (Titel, zuletzt geändert, verknüpfte Welt), Knopf „Neues Konzept“. Leerer Zustand: „Hier sammelst du Spielideen. Du kannst selbst schreiben oder Claude bzw. ChatGPT daran arbeiten lassen.“ Betreiber zusätzlich Umschalter „Alle Nutzer“, fremde Konzepte mit Name und ohne Bearbeiten.
- [x] `/concepts/:id`: Titel, Umschalter „Lesen / Bearbeiten“ (Textfeld mit Markdown), ein Hauptknopf „Speichern“, darunter Dateien (Bilder als Vorschau, Ton mit Abspielen, 3D als Download; Hochladen und Entfernen) und zugeklappt „Verlauf“ mit „Diese Fassung ansehen“ und „Wiederherstellen“. „Löschen“ im Menü, mit Rückfrage.
- [x] Ungespeichertes geht nie still verloren: Rückfrage beim Verlassen; bei 409 bleibt der Text stehen, Meldung „Das Konzept wurde inzwischen geändert“ mit „Neue Fassung ansehen“.
- [x] `/guides`: Liste, Lesen mit Verlauf (Datum, Notiz; Namen nur für den Betreiber). Betreiber zusätzlich „Bearbeiten“, „Archivieren“ und oben „Offene Vorschläge (n)“.
- [x] Vorschlagsansicht: alt und neu nebeneinander (unter 700 Pixeln untereinander), geänderte Zeilen markiert über einen eigenen zeilenweisen Vergleich (kein Paket), Begründung, „Übernehmen“ und „Ablehnen“ mit Grund. Bei veralteter Grundlage ist „Übernehmen“ gesperrt und sagt warum.
- [x] Zugänge: Karte „Spielkonzepte“ auf „Mein Profil“, Menüeinträge „Spielkonzepte“ und „Designregeln“. Zustimmungsseite und Kontotexte unverändert.
- [x] `docs/code-map.md` ergänzen.

## Abnahmekriterien

- [x] Ein Erstnutzer legt ohne Erklärung ein Konzept an, speichert es und hängt ein Bild an.
- [x] Ein Konzept mit `<script>`, `<img onerror=…>` und `javascript:`-Link führt nichts aus und lädt nichts von fremden Adressen.
- [x] Ein per MCP geändertes Konzept steht nach Neuladen da, eine alte Fassung lässt sich wiederherstellen.
- [x] Betreiber übernimmt einen Vorschlag mit sichtbaren Unterschieden; ein normaler Nutzer sieht weder Vorschläge noch Bearbeiten.
- [x] Bedienbar mit Tastatur und bei 360 Pixel Breite. `npm run lint` und `npm run build` sind grün.

## Report-Back

Umgesetzt am 24.12.2026 (`a524817`, davor `52b14a3` mit den gemeinsamen Fehlertexten). Nicht ausgeliefert. `marked` 18.4.4 steht unter MIT-Lizenz.

**Geprüft:** Lint und Build grün. Das gebaute Frontend lief im Browser ohne Fenster gegen eine nachgebildete API, nicht gegen das PHP-Backend: Konzept anlegen samt Bild, Rückfrage beim Verlassen, Konflikt bei Konzept und Leitfaden, Wiederherstellen, Löschen, Sicht ohne Betreiberrecht, Vorschlag vergleichen und übernehmen. Ein Konzept mit `<script>`, `onerror`, `javascript:`-Links, `<iframe>`, `<style>` und fremden Bildern führte nichts aus und rief keine fremde Adresse auf. Bei 360 Pixel Breite läuft keine Seite seitlich über. Tastatur: nur native Bedienelemente, Dialog mit Escape geprüft, kein vollständiger Durchgang.

**Abweichungen und Ergänzungen:** Die Vorschläge haben eigene Adressen (`/guide-proposals`), damit kein Leitfaden-Kürzel mit ihnen kollidiert. Nach einem Konflikt gibt es neben „Neue Fassung ansehen“ auch „Mit meinem Text weitermachen“ und „Meinen Text verwerfen“. Eine verknüpfte Welt wird angezeigt, im Browser aber nicht gewählt; unveröffentlichte Welten fehlen im Katalog und heißen dort „noch nicht veröffentlicht“.
