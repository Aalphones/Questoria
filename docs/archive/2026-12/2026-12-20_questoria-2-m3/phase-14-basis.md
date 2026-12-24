# Phase 14 · 2D-Basis, Sammlung und Feedback

## Kontext

[Gesamtvertrag und Prüfweg](README.md) · [Designvorgaben](../../../design/HANDOFF.md), [Tokens](../../../design/prototype/ds/styles.css), A/features/{map,timeline,result}/, A/ui/hud/, A/services/narration.service.ts, A/app.routes.ts. Die Basis ist als neue 2D-Ansicht nach Konzept freigegeben. Bestehende Karte und Ergebnisansicht behalten ihren Aufbau.

## Umsetzung

- [x] Standalone A/features/base/{base.ts,base.html,base.scss} lazy unter theme/:themeId/base mit authGuard, profileChosenGuard und worldConfigResolver. Gleich beschrifteter Zugang „Basis“ von Weltkarte und HUD nur bei Basisvertrag. Zurück führt zum Ausgangsgebiet, bei Direkteinstieg zur Etappenkarte. Kopfzeile mit Zurück, HQ-Stufe und Sammlung. Darunter horizontal umbrechende Ressourcenleiste mit Icon, Namen, Bestand, bereit und Limit.
- [x] Zentral quadratische Rasterzellen mit mindestens 44 CSS-Pixeln, bei Bedarf scrollbarer Ausschnitt. Aktionsbereich auf breiten Ansichten rechts, auf schmalen als unteres Blatt. Freies Feld öffnet baubare Auswahl. Gebäude zeigt Stufe, nächste Kosten, Ertrag und Aktionen. Platzierung und Verschieben in zwei Schritten mit Vorschau, Bestätigung und Abbruch. Kein Ziehen erforderlich. Tastatur mit Pfeilen, Enter und Escape, Fokus nach Abbruch zurück. Rahmen und Symbol zusätzlich zur Farbe. Während Speicherung erneuten Tap sperren.
- [x] Von Anfang an nächstes erreichbares Ziel benennen. Fehlendes Material mit Quelle und Link zur Mission anzeigen. Sammelansicht mit benannten Medaillen, Gegenständen und Bauplänen inklusive geschützter Bilder. Ergebnis zeigt Erstabschluss oder Wiederholung, tatsächliche Beträge, Lagerverlust und nächste Freigabe. Baufortschritt als direktes Feedback bis zur bestätigten Platzierung, keine künstliche Wartezeit. Nur tatsächlich ausgeführte Effekte vertonen.
- [x] Vorhandenen NarrationService für Ton und freiwilliges Vorlesen nutzen, fehlendes Audio über vorhandenen Textweg. Keine verdeckten Lösungen ansagen. Bei reduzierter Bewegung Endzustand direkt anzeigen. Optionales per Touch und Tastatur erreichbares Infoelement an Produktion, Kosten, Sammeln, Verschieben, Ausbau, Reset und Konfliktaktionen sowie jeder Einstellung. Live-Region für Ergebnis, Lade-, Offline-, Voll-, Leer- und Fehlerzustände spezifizieren. Beispiel-Sprites und Tonrollen im Toolkit erklären.

## Abnahmekriterien

- [x] Nach Integration der Basis die v2-Wirtschaftsfunktionen im Katalog und Aktivierungspfad aus Phase 5 freischalten. Alle beworbenen Funktionen sind im selben Build spielbar.
- [x] Spieler erreichen das erste Gebäude mit Finger oder Tastatur ohne Drag, sehen Kosten vor Bestätigung und nachher Saldo und Bauzustand. Ungültige Platzierung hat einen sichtbaren Grund. Kein verdecktes Pflichtziel auf schmalem Bildschirm.
- [x] Ton aus, Vorlesen, reduzierte Bewegung und fehlende Medien bewahren die Bedienung. Legacy-Welten zeigen keinen leeren Basiszugang.

## Report-Back

Lokal abgeschlossen, nicht gepusht, nicht deployt. Prüfkette `tools/check.ps1` (PHP-Syntax, PHP-Stil, Angular-Lint, Build) endete nach dem letzten Edit mit Exit 0. Die Basis wurde nicht im Browser gespielt, das steht unter „Grenzen“.

### Umsetzung

- **Bildschirm:** `features/base/` (`base`, `base-grid`, `shortfalls`, `collection-list`) lazy unter `theme/:themeId/base` mit `authGuard`, `profileChosenGuard` und `worldConfigResolver`. Ansichtsdaten rechnet `services/base-view.rules.ts` rein aus Welt, Regeln und Spielstand. Alle Änderungen laufen durch `WorldActions.dispatch`, Effekte erscheinen erst nach erfolgreichem Zug.
- **Zugang:** „Basis“ im HUD jeder Weltansicht (Etappen-, Orts-, Ergebnisansicht), nur wenn die Welt einen Basisvertrag hat. Der Resolver leitet Direktlinks auf Welten ohne Basis mit Hinweis zur Etappenkarte um und zeigt nach einem Releasewechsel die Ersatzausstattung (`transition_granted`). Zurück führt zum Ausgangsgebiet, bei Direkteinstieg zur Etappenkarte. Statt eines zusätzlichen Knopfs auf der Weltkarte gibt es den einen Zugang im HUD, damit er auf allen Ansichten gleich heißt und gleich liegt.
- **Bedienung:** Quadratische Zellen (`--size-base-cell`, mindestens 44 px), scrollbarer Ausschnitt, Aktionsbereich breit rechts und schmal als unteres Blatt. Freies Feld zeigt baubare Gebäude mit Kosten, Ertrag und Grund bei Sperre. Platzieren und Verschieben laufen in zwei Schritten (Vorschau, ✓ bestätigen, ✕ abbrechen), kein Ziehen. Pfeile, Enter, Escape, Fokus kehrt nach Abbruch zurück. Gebäude tragen Rahmen und Namensschild, Vorschau gültig durchgezogen und ungültig gestrichelt, nie nur Farbe. Während der Speicherung sind weitere Taps gesperrt.
- **Ziel und Material:** Nächstes erreichbares Ziel von Anfang an. Fehlendes Material nennt Quellen (wiederholbare, erreichbare Missionen mit Link, dann Produktion). Sammelansicht zeigt Medaillen, Gegenstände, Baupläne und Karten mit Name, Bild und Beschreibung.
- **Ergebnis:** Erstabschluss oder Wiederholung, tatsächliche Beträge, Lagerverlust (getrennt vom Zuwachs) und nächstes Ziel mit Link.
- **Ton und Hilfe:** `NarrationService` vorhanden genutzt. Rückmeldungen der Basis werden nur nach erfolgreichem Zug und nur im Vorlesemodus gesprochen, sonst bietet die Ansicht „Vorlesen“ an. `feedback_asset_id` eines Pakets (Rolle `voice`) spielt das Spiel nach einem Abschluss, der dieses Paket vergeben hat, ohne Aufnahme bleibt es beim Text. `ui/info-hint/` ist das „i“ an Produktion, Kosten, Einsammeln, Verschieben, Ausbau, Lager, Sammlung, Reset, Konfliktaktionen und den Einstellungen Vorlesen und Ton. Statusmeldungen laufen über `role="status"`, Fehler zusätzlich über `role="alert"`. Es gibt keine JavaScript-Animationen, der Endzustand erscheint sofort.
- **Freigabe:** `ContentSchemaCatalog::versions()` liefert überall `[1, 2]`. Katalog, Schemawahl und Aktivierung lesen diese eine Stelle. Toolkit-Abschnitt „Die Basis im Spiel“ in `data/_authoring/README.md` erklärt Sprites, Tonrollen, Infoelemente und Live-Region. `docs/code-map.md` ist ergänzt.

### Belege

| Abnahme | Beleg |
|---|---|
| Erstes Gebäude ohne Drag, Kosten vor Bestätigung, danach Saldo | Node-Probe mit nachgebildeter Welt (Zentrale, Säge, Wald, Hafen, drei Missionen) rechnete: Erstbesuch Zentrale Stufe 1 mit Startholz 3/12, Bau von „SAEGE“ → „„SAEGE“ ist gebaut, Stufe 1. Vorrat: HOLZ: 11 → 6.“ Die Vorschau mit Kosten steht vor dem zweiten Schritt im Aktionsbereich. |
| Ungültige Platzierung mit sichtbarem Grund | Auf der Zentrale „Dort steht schon etwas…“, außerhalb „Das passt nicht mehr auf das Raster…“, freies Feld ohne Grund. Ohne Bauplan „Dafür brauchst du den Bauplan…“. Ausbau der Säge vor der Zentrale-Stufe: „Baue zuerst „ZENTRALE“ auf Stufe 2 aus.“ |
| Produktion, Einsammeln, Lagergrenze | Nach 5,5 Minuten 6 bereit (Limit 12), „+6 HOLZ eingesammelt. HOLZ: 6 → 12.“ Lagerverlust „Lager voll · HOLZ: 100 nicht eingelagert“ wird vom Ergebnis erkannt. |
| Ziel und fehlendes Material | Bei 3 Holz „Dir fehlt: 2 HOLZ.“ mit Quellen Mission 1, Mission 2 und Produktion SAEGE. Ziel hinter dem Hafen nennt „„ZENTRALE“ auf Stufe 2 ausbauen. Dir fehlt: 5 HOLZ.“ |
| Kein verdecktes Pflichtziel auf schmalem Bildschirm | Ziel, Ressourcen und Aktionsbereich stehen im Seitenfluss, das untere Blatt ist auf `--size-base-sheet-block` begrenzt und klebt am Rand, die Ressourcenleiste bricht um. Nur per Stilregeln abgeleitet, nicht gemessen. |
| Ton aus, Vorlesen, reduzierte Bewegung, fehlende Medien | Sprechen nur über `NarrationService.speak` im Modus „listen“ und mit Ton an. Bilder laufen über `qst-image-slot` mit Platzhalter, Gebäude haben Rahmen und Namen auch ohne Sprite. Keine JS-Animation, Fortschritt als `<progress>`. Code-Prüfung, kein Hörtest. |
| Legacy-Welten ohne leeren Zugang | HUD erzeugt den Basislink nur bei `rules.base`, Resolver leitet `isBase`-Ziele ohne Basis auf die Etappenkarte um. |
| Freigabe überall | `versions()` ohne Umgebungsabfrage, `tools/check.ps1` Exit 0. |

### Grenzen

- Kein Browserlauf der Basis (Layout schmal und breit, Touch, Tastatur, Fokus, Vorlesen, Ton, reduzierte Bewegung, Screenreader, Tablet) und kein Hörtest des Feedbacktons. Das steht als Eintrag für Phase 16 in FINDINGS.
- Dynamische Vergaben (`reward` mit `choice` oder `reward_id` während der Mission) spielen keinen eigenen Feedbackton, nur Pakete aus `first_clear_reward_ids` und `repeat_reward_ids`.
- Auf dem Server ist V2 erst nach dem nächsten Gesamtdeploy mit Migrationen verfügbar. Dieser Lauf hat nichts deployt.
