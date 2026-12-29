# ADR-038 · Datenpools und dynamische Felder

Angenommen am 21.12.2026 für M3.

## Datenfluss

Eine Mission nennt ihre Datenquellen in `data_pool_ids`. Schritte schreiben deklarierte Ergebnisse nach `round` oder `mission`, spätere Schritte lesen sie in freigegebenen Feldern. Dieselbe Eventliste bestimmt die Reihenfolge, eine zweite Ablaufsteuerung gibt es nicht. `round` endet mit der Runde, `mission` mit dem Lauf.

Ein `data_pool` ist ein eigenes Objekt der Welt. Er wird versioniert wie eine Mission, kommt je Release genau einmal vor und gehört nicht in die Weltantwort. Werte und Metadaten sind freie Daten: Ein Schlüssel wie `card_id` macht einen Text darin nicht zum Verweis. Verweise tragen die Kennzeichnung `$content` oder `$asset` und werden wie jeder andere Bezug geprüft und beim Anlegen vom Alias aufgelöst.

Alternative war, Pools in die Mission einzubetten. Damit bräuchten zwei Missionen zwei Kopien, und die Element-IDs liefen auseinander.

## Versionswechsel

Alle Erweiterungen stehen nur in Katalog v2, v1 bleibt unverändert. Ein dynamisches Feld ist an der Form `{"$bind": "…"}` erkennbar. Ein gewöhnlicher Text bleibt wörtlich, auch wenn er `${…}` oder `{zahl}` enthält. So ändert sich kein vorhandener Dialog, und Autoren sehen im Entwurf, welches Feld zur Laufzeit gefüllt wird. `pool` und `generated` innerhalb einer Lernstufe behalten Bedeutung und Auswertung in `resolve-event-config.ts`.

`outputs` ist beschrieben und prüfbar, aber an jedem Eventtyp gesperrt, bis seine Komponente die Ausgabe wirklich schreibt (`DataFlow::PRODUCERS`). Die Vollprüfung lässt damit keine Mission durch, die der Browser nicht spielen könnte.

## Auflösung

Eine Vollreferenz `${round.teile}` liefert den Wert mit seinem Typ. In einen Text eingebettet sind nur Text, endliche Zahlen und Wahrheitswerte erlaubt. Der eingesetzte Wert wird nicht noch einmal ausgewertet. Fehlend ist ein Fehler, `null` ein Wert. Gelesen werden nur eigene Felder und vorhandene Listenplätze, `__proto__`, `constructor` und `prototype` sind auf jeder Ebene gesperrt. Es gibt weder Ausdrücke noch Zugriff auf Konto, Spielstand oder Laufzeitobjekte.

## Speichervertrag

Der Spielstand bleibt in dieser Stufe unverändert. Der Kontext eines Laufs darf 32 KiB belegen, ein Achtel der Spielstandgrenze von 256 KiB. Wenn die Runden den Kontext sichern, bleibt damit Platz für Fortschritt, Basis und Quittungen. Gesichert werden dann Ergebnisse und Element-IDs, nie der Pool.

Ein Pool umfasst höchstens 500 Elemente, 128 KiB und acht Ebenen. Leere Listen und Objekte sind darin verboten, weil PHP beide nach dem Lesen nicht unterscheiden kann und der Typ sonst unbemerkt wechselt. Zahlen bleiben im Bereich, den der Browser genau darstellt.

## Vertrauensgrenze

Der Server prüft Besitz, Format, Verweise, Medienrollen, Typen und Reihenfolge, bevor ein Release entsteht. Ausgelost und eingesetzt wird im Browser. Ergebnisse sind Angaben des Spielers und keine Grundlage für Rechte oder Vergaben an andere Konten.

Die Pools kommen über `GET /api/content/themes/{welt}/data-pools/{pool}?release_id=…` und die gleiche Route der Entwurfsvorschau. Beide verlangen Sitzung und Zugriff auf Welt und Release. Das ist eine Leseroute für eine Inhaltsart wie bei Episode und Event, kein Endpunkt für eine Spielmechanik. Neue Mechaniken nutzen dieselbe Route. Spieler erhalten `id` und `entries`, der Arbeitsname bleibt bei den Autoren. Der Browser lädt einen Pool je Release und Sitzung einmal. Alles Ausgelieferte ist für den Spieler lesbar, Lösungen in Pools sind also nicht geheim.

## Folgen

Ein neues dynamisches Feld braucht den Eintrag in Schema und `DataFlow::FIELDS`, ein neuer erzeugender Eventtyp den in `DataFlow::PRODUCERS` samt Komponente. Regeln für Schlüssel, Pfade und Tiefe stehen in PHP und TypeScript und müssen gemeinsam geändert werden.

## Nachtrag 29.12.2026: Aufnahmen und alle Aufgabentypen

`question_audio_path` ist bei allen bewerteten Typen bindbar, im Kletterlevel je Tor. Gebunden wird eine Medienreferenz der Rolle `voice`, Browser und Flussprüfung setzen daraus die Medien-ID ein. `dynamic_audio` gilt nur noch für eine feste Aufnahme neben dynamischer Frage. `number_line` (`min`, `max`, `target`, `step`, `label_every`) und `image_search` (`image`, `targets`, `find_all`, `find_count`) stehen in Version 2 auch inline und lassen sich aus einem Pool speisen. Ihre Wertregeln prüft die Flussprüfung mit den eingesetzten Werten. Ergebnisausgaben erhalten beide nicht.
