# Phase 14 · 2D-Basis, Sammlung und Feedback

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · [Designvorgaben](../../design/HANDOFF.md), [Tokens](../../design/prototype/ds/styles.css), A/features/{map,timeline,result}/, A/ui/hud/, A/services/narration.service.ts, A/app.routes.ts. Die Basis ist als neue 2D-Ansicht nach Konzept freigegeben. Bestehende Karte und Ergebnisansicht behalten ihren Aufbau.

## Umsetzung

- [ ] Standalone A/features/base/{base.ts,base.html,base.scss} lazy unter theme/:themeId/base mit authGuard, profileChosenGuard und worldConfigResolver. Gleich beschrifteter Zugang „Basis“ von Weltkarte und HUD nur bei Basisvertrag. Zurück führt zum Ausgangsgebiet, bei Direkteinstieg zur Etappenkarte. Kopfzeile mit Zurück, HQ-Stufe und Sammlung. Darunter horizontal umbrechende Ressourcenleiste mit Icon, Namen, Bestand, bereit und Limit.
- [ ] Zentral quadratische Rasterzellen mit mindestens 44 CSS-Pixeln, bei Bedarf scrollbarer Ausschnitt. Aktionsbereich auf breiten Ansichten rechts, auf schmalen als unteres Blatt. Freies Feld öffnet baubare Auswahl. Gebäude zeigt Stufe, nächste Kosten, Ertrag und Aktionen. Platzierung und Verschieben in zwei Schritten mit Vorschau, Bestätigung und Abbruch. Kein Ziehen erforderlich. Tastatur mit Pfeilen, Enter und Escape, Fokus nach Abbruch zurück. Rahmen und Symbol zusätzlich zur Farbe. Während Speicherung erneuten Tap sperren.
- [ ] Von Anfang an nächstes erreichbares Ziel benennen. Fehlendes Material mit Quelle und Link zur Mission anzeigen. Sammelansicht mit benannten Medaillen, Gegenständen und Bauplänen inklusive geschützter Bilder. Ergebnis zeigt Erstabschluss oder Wiederholung, tatsächliche Beträge, Lagerverlust und nächste Freigabe. Baufortschritt als direktes Feedback bis zur bestätigten Platzierung, keine künstliche Wartezeit. Nur tatsächlich ausgeführte Effekte vertonen.
- [ ] Vorhandenen NarrationService für Ton und freiwilliges Vorlesen nutzen, fehlendes Audio über vorhandenen Textweg. Keine verdeckten Lösungen ansagen. Bei reduzierter Bewegung Endzustand direkt anzeigen. Optionales per Touch und Tastatur erreichbares Infoelement an Produktion, Kosten, Sammeln, Verschieben, Ausbau, Reset und Konfliktaktionen sowie jeder Einstellung. Live-Region für Ergebnis, Lade-, Offline-, Voll-, Leer- und Fehlerzustände spezifizieren. Beispiel-Sprites und Tonrollen im Toolkit erklären.

## Abnahmekriterien

- [ ] Nach Integration der Basis die v2-Wirtschaftsfunktionen im Katalog und Aktivierungspfad aus Phase 5 freischalten. Alle beworbenen Funktionen sind im selben Build spielbar.
- [ ] Spieler erreichen das erste Gebäude mit Finger oder Tastatur ohne Drag, sehen Kosten vor Bestätigung und nachher Saldo und Bauzustand. Ungültige Platzierung hat einen sichtbaren Grund. Kein verdecktes Pflichtziel auf schmalem Bildschirm.
- [ ] Ton aus, Vorlesen, reduzierte Bewegung und fehlende Medien bewahren die Bedienung. Legacy-Welten zeigen keinen leeren Basiszugang.

## Report-Back
