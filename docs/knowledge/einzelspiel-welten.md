# Einzelspielwelten (Schema 2)

`world_type: single_game` eröffnet ein eigenständiges, wiederholbares Spiel
statt einer Etappenkarte oder Mission. `single_game.kind: card_duel` nutzt
den identischen Kartenspielkern wie Missionsduelle. `single_game.config`
entspricht `get_schema(card_duel, 2)`.

`single_game.rewards.win` und `loss` nennen existierende Belohnungspakete
mit Stadtrohstoffen. Optional `draw` (sonst Verlustpakete).
Keine Anbindung an Trophäen, Kapitel, Fake-Missionen, Lernstufen, städtische
Spielstärkeboni oder Echtgeld. Die Stadt verwendet das bestehende Rohstoff-
und Lagerlimit. Belohnung und Ergebnis werden in einem Journalzug gebucht;
das Match kann nicht durch wiederholte Übermittlung erneut abgerechnet werden.
Abbruch zahlt nichts; eine angefangene Partie bleibt sonst versionsgebunden
wiederaufnehmbar. Der Seed wird aus Content-Seed und Matchnummer abgeleitet.

Für faire Partien ist der Kartenpool von Anfang an vollständig verfügbar; `unlock_item_id` auf Spielkarten ist hier ausgeschlossen. Kosmetika (`single_game.cosmetics`) tragen `id`, `label`, optional
`unlock_item_id` (erspielter Weltgegenstand) und `sprite`. Die gewählte
Optik wird dauerhaft gespeichert und verändert niemals Spielfähigkeiten.
Eigene Kartenbilder und Beschreibungen verwenden; keine Fremdmarken.
Weitere Einzelspielmechaniken können künftig eigene geschlossene
Konfigurationen erhalten.

Der Stadtnachweis kann `{"match":"loss","count":3}` benutzen. Es werden konservativ drei reguläre Niederlagen-Prämien gerechnet, nicht Siege. Keine Kapitel oder Missionen müssen erfunden werden.
