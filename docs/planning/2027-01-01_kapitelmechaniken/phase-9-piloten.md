# 9 · Zusammenspiel und Freigabe der Mechaniken

## Kontext

[Verträge](README.md), [Bedienung](bedienung.md), [Kapitelzuordnung](kapitel.md), die Abnahmekriterien aus Phasen 0–8, `docs/conventions/linting.md`, `docs/mechanics/polish/mobile-input.md`, `tools/browser/lib.cjs`. Für die Laborfassungen neutrale eigene Szenen mit den geforderten Eingaben, Übergängen und Datenmengen nutzen. Keine fremden Figuren, Filmszenen oder Musik nachbilden. Spielmechanik, Medienproduktion und Veröffentlichung getrennt ausweisen.

## Umsetzung

- [ ] Für alle [Audio-Piloten](audio-piloten.md) Entscheidung, Stationsreihenfolge und Integrationsbeleg abgleichen. Fehlende Integration nach erfolgreichem Pilot vor Abschluss nachholen. Offene und negative Ergebnisse dürfen keine Worker-Umstellung ausgelöst haben.

- [ ] [Gemeinsame Kerne und MCP-Vertrag](kerne-und-mcp.md) anwenden. Zweitvarianten über den MCP-Autorenweg ohne Codeänderung belegen. Schema, Vorschau, Persistenz, Fehlerpfade und alte Profile vergleichen.

- [ ] Vorhandene neutrale Funktionsproben als drei kurze V2-Beispielketten unter `data/_authoring/examples/kapitelmechaniken/` in zwei Weltkonfigurationen für RPG und Abenteuer mit zwei Kapiteln führen. Platzhalter im Labor sind erlaubt, Vorschaufreigabe erst mit gültigen Medien. Nummern unten bezeichnen Prüffälle, keine nachzubauenden Level. Alle Abschnitte über die echte Ereignisfolge und den normalen Speicherweg spielen. Einen fehlenden Profiltyp in einem alten Client als Versionskonflikt behandeln, kein stilles Umschalten auf einen anderen Spieltyp.
- [ ] Zustandswechsel M01–05 mit neutralen Daten durchspielen. Vor der ersten Freischaltung Hub verlassen und zurückkehren. Nach der ersten Aufwertung vor der nächsten Begegnung neu laden. M10, M14 → M16 ohne Nebenpfad und M18 mit den Pflichtressourcen einrichten. Die zwei freiwilligen Aufgaben später in umgekehrter Reihenfolge nachholen und den Endbestand vergleichen.
- [ ] R06 → R11 → R02 → R12/13 → R20 → R18 ist die Reihenfolge der Laborproben, unabhängig von der späteren Erzählfolge. Ergänzend R05 ohne Seil, R07 ohne Verfolger und R22 mit Profilwechsel. Kontrolle am schwierigsten Übergang vom bewegten Griff ins Wasser mit laufender Begleiterbewegung und Pause. Erreichbarkeit beider Lösungen, Rückkehr aus dem Atelier und Wiederverwendung des Werks zeigen.
- [ ] V05/08 im ruhigen Becken, V09 im Sturm, V13 mit Abstandsdruck und V19/22 mit verschiedenen Enden. Danach V02 separat und V06 als zusammenhängende Sequenz aus Erkundung, Entdeckung, Musik und freiwilliger Antwort. Falsche Antwort, ausgeschalteter Ton und verpasste optionale Interaktion müssen den Pflichtweg offenlassen.
- [ ] Für alle drei Ketten die in der Bedienmatrix genannten Wege einschließlich Einstieg, Pause, Hilfe, Neustart und Belohnung durchgehen. Smartphone mit 320 × 568, 390 × 844, 412 × 915 und kurzer Queransicht 844 × 390, Tablet und Desktop. Auf echtem Touchgerät sowie mit Hardwaretastatur und Standardcontroller bestätigen. Simulierte Ansichten kennzeichnen. Drehung und Wechsel im gehaltenen Zustand, Controllerverlust, Wiederanschluss, Fokusverlust, Zoom, sichere Ränder, reduzierte Bewegung und stumme Wiedergabe einbeziehen.
- [ ] In Verfolgung, Wasser und Lichtszene Bildzeiten, aufgelaufene Simulationsschritte, Zeit von Eingabe bis sichtbarer Reaktion und Speichergröße festhalten. Gleichen Abschnitt ohne Dekoration als Vergleich verwenden. Bei Überlast zuerst Partikel, Reflexionen und Hintergrundebenen reduzieren. Eingaben, Kollisionsschritte und Warnzeit erhalten. Kein automatischer Erfolg durch Bildaussetzer. Nach wiederholtem Szenenwechsel bleiben keine alten Eingabehandler, Physikwelten oder Audiokanäle aktiv.
- [ ] Bestehenden V1-Physikpilot, normales Kletterlevel, alte Fahrt, alten Heldenkampf und normale bewertete Frage mit Bestandsständen gegenprüfen. In `frontend/` die vorhandenen Befehle `npm run build` und `npm run lint`, in `backend/` `composer lint` verwenden. Autorenbeispiele gegen das tatsächliche Schema und in der Entwurfsvorschau prüfen. Kein neues Testgerüst. Befunde mit Gerät, Release und beobachtetem Ergebnis im Phasenbericht festhalten.

## Abnahmekriterien

- Alle [Bildkriterien](artifacts/README.md) einzeln mit Beleg und Abweichung dokumentieren. Eine offene Pflichtreferenz verhindert den Abschluss. Der Nachbau der Varianten aus den Phasen 0–8 gelingt allein mit den veröffentlichten MCP-Beschreibungen und den Medien der Laborwelt.

- Zu jedem Eintrag der Kapitelzuordnung steht ein geprüfter Bestandsweg oder ein spielbarer Profilnachweis bereit. Die Zuordnung führt keine offene Pflichtmechanik mehr. Reihenfolge der Laborproben verändert die spätere Kapitelreihenfolge nicht.
- Derselbe bestätigte Stand liefert bei Gerätewechsel dieselben Gegenstände, Freischaltungen, Bilder und Ergebnisse. Abbruch beim Speichern und doppelte Eingaben erzeugen keinen zweiten Abschluss. Bei fehlerhafter optionaler Darstellung kann weitergespielt werden.
- Ein fehlender Geräte-, Medien- oder Hörnachweis bleibt mit konkretem Umfang sichtbar. Mechanikfreigabe umfasst keine Veröffentlichung und keine Freigabe der späteren Kapitelmedien.

## Report-Back
